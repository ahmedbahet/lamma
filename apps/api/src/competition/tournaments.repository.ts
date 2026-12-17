import type { Transaction } from '@lamma/database';
import { allows, ownsResource } from '@lamma/permissions';
import { matchResults, rankedGames, type TournamentAction, type TournamentCreate } from '@lamma/validation';
import { createRoom, eligible } from '../games/games.repository';
import { actor } from '../profiles/profiles.repository';
import { nextStage } from './brackets';
import { initialRating } from './rating';
import { competitiveConfig } from './ranked';

type Tournament = NonNullable<Awaited<ReturnType<Transaction['tournament']['findUnique']>>>;
type Match = NonNullable<Awaited<ReturnType<Transaction['tournamentMatch']['findUnique']>>>;
type Entry = NonNullable<Awaited<ReturnType<Transaction['tournamentEntry']['findUnique']>>>;
type MatchAction = Extract<TournamentAction, { matchId: string }>;
const missing = (): never => { throw Error('NOT_FOUND'); };
const conflict = (): never => { throw Error('CONFLICT'); };

async function lock(tx: Transaction, id: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'competition:tournament:' + id}, 0))`;
}

function summary(event: Tournament & { entries: { userId: string }[]; _count: { entries: number } }, viewer: string) {
  return {
    id: event.id, title: event.title, format: event.format, status: event.status,
    owner: ownsResource(viewer, event.ownerId),
    opensAt: event.opensAt.toISOString(), closesAt: event.closesAt.toISOString(),
    startsAt: event.startsAt.toISOString(), capacity: event.capacity, registered: event._count.entries,
    entered: event.entries.some((entry) => ownsResource(viewer, entry.userId)),
  };
}

function visibility(viewer: string) {
  return {
    OR: [{ ownerId: viewer }, { status: { notIn: ['DRAFT', 'ARCHIVED'] } }],
  };
}

async function access(tx: Transaction, viewer: string, id: string) {
  const tournament = await tx.tournament.findFirst({ where: { id, ...visibility(viewer) } });
  if (!tournament) return missing();
  await eligible(tx, viewer, [tournament.ownerId]);
  return tournament;
}

export async function listTournaments(tx: Transaction, viewer: string) {
  await eligible(tx, viewer, []);
  const visible = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM tournaments WHERE
      (owner_id = ${viewer}::uuid OR status NOT IN ('DRAFT','ARCHIVED'))
      AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE
        (owner_id = ${viewer}::uuid AND target_id = tournaments.owner_id) OR
        (owner_id = tournaments.owner_id AND target_id = ${viewer}::uuid))
    ORDER BY starts_at DESC, id DESC LIMIT 50
  `;
  const rows = await tx.tournament.findMany({
    where: { id: { in: visible.map(({ id }) => id) } },
    orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
    include: {
      entries: { where: { userId: viewer }, select: { userId: true } },
      _count: { select: { entries: true } },
    },
  });
  return { items: rows.map((row) => summary(row, viewer)) };
}

async function gameSlug(tx: Transaction, versionId: string) {
  const version = await tx.gameVersion.findUniqueOrThrow({ where: { id: versionId } });
  const { slug } = await tx.gameDefinition.findUniqueOrThrow({ where: { id: version.definitionId } });
  if (!rankedGames.some((game) => game === slug)) return missing();
  return { slug, version: version.version };
}

export async function viewTournament(tx: Transaction, viewer: string, id: string) {
  const event = await access(tx, viewer, id);
  const [entries, brackets, game] = await Promise.all([
    tx.tournamentEntry.findMany({ where: { tournamentId: id } }),
    tx.tournamentBracket.findMany({
      where: { tournamentId: id }, orderBy: { round: 'asc' },
      include: { matches: { orderBy: { position: 'asc' } } },
    }),
    gameSlug(tx, event.versionId),
  ]);
  const keys = new Map(entries.map((entry) => [entry.id, entry]));
  const mine = entries.find((entry) => ownsResource(viewer, entry.userId));
  const owner = ownsResource(viewer, event.ownerId);
  const matches = brackets.flatMap((bracket) => bracket.matches.map((match) => {
    const participant = mine?.id === match.aId || mine?.id === match.bId;
    return {
      id: match.id, round: bracket.round, group: match.group, seedA: keys.get(match.aId)?.seed,
      seedB: keys.get(match.bId)?.seed, entryA: match.aId, entryB: match.bId,
      winner: match.winnerId ? keys.get(match.winnerId)?.seed : null,
      roomId: participant ? match.roomId : null,
      mine: participant, scheduledAt: match.scheduledAt.toISOString(), dueAt: match.dueAt.toISOString(),
      outcome: match.outcome,
    };
  }));
  const disputes = await tx.competitiveDispute.findMany({
    where: { match: { tournamentId: id }, ...(owner ? {} : { actorId: viewer }) },
    select: { id: true, matchId: true, reason: true, status: true },
    orderBy: { id: 'desc' }, take: 50,
  });
  return {
    ...summary({ ...event, entries, _count: { entries: entries.length } }, viewer),
    slug: game.slug, reward: event.reward,
    champion: event.championEntryId ? keys.get(event.championEntryId)?.seed : null,
    matches, disputes,
  };
}

export async function createTournament(tx: Transaction, viewer: string, input: TournamentCreate, now = new Date()) {
  await eligible(tx, viewer, []);
  await lock(tx, 'owner:' + viewer);
  const prior = await tx.tournament.findUnique({
    where: { ownerId_requestId: { ownerId: viewer, requestId: input.requestId } },
  });
  if (prior) return viewTournament(tx, viewer, prior.id);
  const { slug, opensAt: opens, closesAt: closes, startsAt: starts, ...options } = input;
  const [opensAt, closesAt, startsAt] = [new Date(opens), new Date(closes), new Date(starts)];
  if (closesAt <= now || opensAt >= closesAt || closesAt > startsAt ||
      (input.format === 'GROUPS' && input.capacity < 4)) throw Error('INVALID_INPUT');
  const config = competitiveConfig(slug);
  const definition = await tx.gameDefinition.findFirst({ where: { slug, enabled: true } });
  if (!definition || !config) return missing();
  const version = await tx.gameVersion.findUnique({
    where: { definitionId_version: { definitionId: definition.id, version: config.version } },
  });
  if (!version) return missing();
  const open = await tx.tournament.count({
    where: { ownerId: viewer, status: { notIn: ['COMPLETED', 'CANCELED', 'ARCHIVED'] } },
  });
  if (open >= 10) return conflict();
  const event = await tx.tournament.create({
    data: { ...options, ownerId: viewer, versionId: version.id, opensAt, closesAt, startsAt },
  });
  return viewTournament(tx, viewer, event.id);
}

async function schedule(tx: Transaction, event: Tournament, now: Date) {
  const entries = await tx.tournamentEntry.findMany({
    where: { tournamentId: event.id }, orderBy: { seed: 'asc' },
  });
  const brackets = await tx.tournamentBracket.findMany({
    where: { tournamentId: event.id }, orderBy: { round: 'asc' }, include: { matches: true },
  });
  const matches = brackets.flatMap((bracket) => bracket.matches);
  if (matches.some((match) => match.outcome === 'PENDING')) return;
  const next = nextStage(event.format, entries.map((entry) => ({ id: entry.id, seed: entry.seed! })), matches);
  if ('winner' in next) {
    await tx.tournament.update({ where: { id: event.id }, data: { status: 'COMPLETED', championEntryId: next.winner } });
    return;
  }
  const round = (brackets.at(-1)?.round ?? 0) + 1;
  const firstSlot = Math.max(now.getTime(), event.startsAt.getTime());
  const window = event.matchWindow * 60_000;
  await tx.tournamentBracket.create({
    data: {
      tournamentId: event.id, round, kind: next.kind,
      matches: { create: next.pairs.map(({ slot, ...pair }, position) => ({
        ...pair, position,
        scheduledAt: new Date(firstSlot + (slot ?? 0) * window),
        dueAt: new Date(firstSlot + ((slot ?? 0) + 1) * window),
      })) },
    },
  });
}

async function join(tx: Transaction, event: Tournament, viewer: string, now: Date) {
  const identity = { tournamentId: event.id, userId: viewer };
  const where = { tournamentId_userId: identity };
  if (await tx.tournamentEntry.findUnique({ where })) return;
  if (event.status !== 'REGISTRATION_OPEN' || now < event.opensAt || now >= event.closesAt) return conflict();
  const entries = await tx.tournamentEntry.findMany({ where: { tournamentId: event.id }, select: { userId: true } });
  if (entries.length >= event.capacity) return conflict();
  await eligible(tx, viewer, entries.map((row) => row.userId));
  const season = await tx.season.findFirst({ where: { startsAt: { lte: now }, endsAt: { gt: now } } });
  const current = season && await tx.playerRating.findUnique({
    where: { seasonId_versionId_userId: { seasonId: season.id, versionId: event.versionId, userId: viewer } },
  });
  const rating = current?.rating ?? initialRating;
  if (rating < event.minRating) throw Error('DENIED');
  await tx.tournamentEntry.create({ data: { ...identity, rating } });
}

async function seeds(tx: Transaction, event: Tournament) {
  if (event.status !== 'REGISTRATION_CLOSED') return conflict();
  const entries = await tx.tournamentEntry.findMany({
    where: { tournamentId: event.id },
    orderBy: event.seeding === 'RATING' ? [{ rating: 'desc' }, { id: 'asc' }] : [{ id: 'asc' }],
  });
  if (entries.length < (event.format === 'GROUPS' ? 4 : 2)) return conflict();
  for (const [index, entry] of entries.entries()) {
    await tx.tournamentEntry.update({ where: { id: entry.id }, data: { seed: index + 1 } });
  }
}

async function advanceStatus(tx: Transaction, event: Tournament, op: string, now: Date) {
  const transitions: Record<string, [string[], string]> = {
    publish: [['DRAFT'], 'PUBLISHED'],
    open: [['PUBLISHED'], 'REGISTRATION_OPEN'],
    close: [['REGISTRATION_OPEN'], 'REGISTRATION_CLOSED'],
    seed: [['REGISTRATION_CLOSED'], 'SEEDED'],
    activate: [['SEEDED'], 'ACTIVE'],
    cancel: [['DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'SEEDED'], 'CANCELED'],
    archive: [['COMPLETED', 'CANCELED'], 'ARCHIVED'],
  };
  const transition = transitions[op];
  if (!transition) return conflict();
  const [before, status] = transition;
  if (event.status === status) return;
  if (!before.includes(event.status)) return conflict();
  if (op === 'open' && (now < event.opensAt || now >= event.closesAt)) return conflict();
  if (op === 'seed') await seeds(tx, event);
  const updated = await tx.tournament.update({ where: { id: event.id }, data: { status } });
  if (op === 'activate') await schedule(tx, updated, now);
}

async function entriesForMatch(tx: Transaction, match: Match) {
  const entries = await tx.tournamentEntry.findMany({ where: { id: { in: [match.aId, match.bId] } }, orderBy: { seed: 'asc' } });
  const [a, b] = entries;
  if (!a || !b) return missing();
  return [a, b] as const;
}

async function play(tx: Transaction, event: Tournament, match: Match, entries: readonly [Entry, Entry], now: Date) {
  if (match.roomId) return;
  if (now < match.scheduledAt || now >= match.dueAt || match.outcome !== 'PENDING') return conflict();
  const [first, second] = entries;
  const peers = [first.userId, second.userId];
  for (const userId of peers) await eligible(tx, userId, peers);
  const game = await gameSlug(tx, event.versionId);
  const config = competitiveConfig(game.slug);
  if (!config || game.version !== config.version) return missing();
  const room = await createRoom(tx, first.userId, {
    ...game, kind: 'BATTLE', requestId: match.resultId ?? match.id, settings: config.settings,
  });
  if (!('roomId' in room)) return conflict();
  await tx.gameRoomMember.create({ data: { userId: second.userId, roomId: room.roomId } });
  await tx.tournamentMatch.update({ where: { id: match.id }, data: { roomId: room.roomId } });
}

async function decide(
  tx: Transaction, event: Tournament, match: Match,
  data: { winnerId: string | null; outcome: string; resultId?: string },
  now: Date,
) {
  await tx.tournamentMatch.update({ where: { id: match.id }, data });
  await schedule(tx, event, now);
}

async function reviewAccess(tx: Transaction, viewer: string, event: Tournament, sessionId: string, now: Date) {
  const [subject, grant, session] = await Promise.all([
    actor(tx, viewer),
    tx.tournamentReviewGrant.findUnique({ where: { tournamentId_sessionId: { tournamentId: event.id, sessionId } } }),
    tx.session.findFirst({ where: { id: sessionId, userId: viewer, revokedAt: null, expiresAt: { gt: now } } }),
  ]);
  if (!session || !grant || grant.mfaAt > now || now.getTime() - grant.mfaAt.getTime() > 600_000 ||
      !allows({ ...subject, staff: { role: 'moderator', mfa: true } }, 'review', { ownerId: event.ownerId, blocked: false }))
    throw Error('DENIED');
}

async function review(tx: Transaction, event: Tournament, match: Match, viewer: string, sessionId: string,
    input: Extract<MatchAction, { op: 'review' }>, now: Date) {
  await reviewAccess(tx, viewer, event, sessionId, now);
  const duplicate = await tx.competitiveDispute.findUnique({ where: { actorId_requestId: { actorId: viewer, requestId: input.requestId } } });
  if (duplicate) {
    if (duplicate.matchId !== match.id || duplicate.correctedWinnerId !== input.winnerId) return conflict();
    return;
  }
  if (!['ACTIVE', 'COMPLETED'].includes(event.status) || match.outcome === 'PENDING') return conflict();
  if (input.winnerId && ![match.aId, match.bId].includes(input.winnerId)) throw Error('INVALID_INPUT');
  if (input.disputeId) {
    const changed = await tx.competitiveDispute.updateMany({
      where: { id: input.disputeId, matchId: match.id, status: 'OPEN' },
      data: { status: input.winnerId ? 'CORRECTED' : 'DISMISSED' },
    });
    if (changed.count !== 1) return conflict();
  }
  await tx.competitiveDispute.create({
    data: {
      matchId: match.id, actorId: viewer, requestId: input.requestId, reason: input.reason,
      status: input.winnerId ? 'CORRECTED' : 'DISMISSED', previousWinnerId: match.winnerId,
      correctedWinnerId: input.winnerId,
    },
  });
  await tx.auditLog.create({ data: {
    actorId: viewer, action: input.winnerId ? 'tournament.result.corrected' : 'tournament.dispute.dismissed', resourceId: match.id,
  } });
  if (!input.winnerId || input.winnerId === match.winnerId) return;
  const bracket = await tx.tournamentBracket.findUniqueOrThrow({ where: { id: match.bracketId } });
  const later = { tournamentId: event.id, round: { gt: bracket.round } };
  const playedAfter = await tx.tournamentMatch.findFirst({
    where: { bracket: later, OR: [{ roomId: { not: null } }, { outcome: { not: 'PENDING' } }, { disputes: { some: {} } }] },
  });
  if (playedAfter) return conflict();
  await tx.tournamentBracket.deleteMany({ where: later });
  const updated = await tx.tournament.update({
    where: { id: event.id }, data: { status: 'ACTIVE', championEntryId: null },
  });
  await decide(tx, updated, match, { winnerId: input.winnerId, outcome: 'CORRECTED' }, now);
}

async function matchAction(tx: Transaction, event: Tournament, viewer: string, sessionId: string, input: MatchAction, now: Date) {
  const match = await tx.tournamentMatch.findFirst({ where: { id: input.matchId, tournamentId: event.id } });
  if (!match) return missing();
  const entries = await entriesForMatch(tx, match);
  const mine = entries.find((entry) => ownsResource(viewer, entry.userId));
  if (input.op === 'review') return review(tx, event, match, viewer, sessionId, input, now);
  if (!mine && (input.op !== 'noShow' || !ownsResource(viewer, event.ownerId))) return missing();
  if (input.op === 'dispute') {
    if (match.outcome === 'PENDING' || !mine) return conflict();
    const old = await tx.competitiveDispute.findUnique({ where: { actorId_requestId: { actorId: viewer, requestId: input.requestId } } });
    if (old && (old.matchId !== match.id || old.reason !== input.reason)) return conflict();
    if (!old) await tx.competitiveDispute.create({
      data: { matchId: match.id, actorId: viewer, requestId: input.requestId, reason: input.reason },
    });
    return;
  }
  if (input.op === 'forfeit' && match.outcome === 'FORFEIT' && match.winnerId !== mine?.id) return;
  if (event.status !== 'ACTIVE' || match.outcome !== 'PENDING') return conflict();
  if (input.op === 'play') return play(tx, event, match, entries, now);

  const ready: { userId: string | null }[] = [];
  if (match.roomId) {
    // Serialize with the room start action and reserve any persisted engine result for the worker.
    await tx.$queryRaw`SELECT id FROM game_rooms WHERE id=${match.roomId}::uuid FOR UPDATE`;
    const room = await tx.gameRoom.findUniqueOrThrow({ where: { id: match.roomId } });
    if (room.phase === 'STARTED' && input.op !== 'forfeit') return conflict();
    if (room.phase === 'CLOSED' && await tx.gameMatch.findUnique({ where: { roomId: match.roomId } }))
      return conflict();
    ready.push(...await tx.gameRoomMember.findMany({
      where: { roomId: match.roomId, ready: true, leftAt: null }, select: { userId: true },
    }));
    if (room.phase === 'LOBBY')
      await tx.gameRoom.update({ where: { id: match.roomId }, data: { phase: 'CLOSED' } });
  }
  if (input.op === 'forfeit') {
    await decide(tx, event, match, { winnerId: entries.find((entry) => entry.id !== mine?.id)!.id, outcome: 'FORFEIT' }, now);
  } else {
    if (now < match.dueAt || ready.length === 2) return conflict();
    const winnerId = entries.find((entry) => entry.userId === ready[0]?.userId)?.id ?? entries[0].id;
    await decide(tx, event, match, { winnerId, outcome: 'NO_SHOW' }, now);
  }
}

export async function manageTournament(tx: Transaction, viewer: string, sessionId: string, id: string, input: TournamentAction, now = new Date()) {
  await lock(tx, id);
  const event = await access(tx, viewer, id);
  if (input.op === 'register') await join(tx, event, viewer, now);
  else if (input.op === 'withdraw') {
    if (event.status !== 'REGISTRATION_OPEN' || now >= event.closesAt) return conflict();
    await tx.tournamentEntry.deleteMany({ where: { tournamentId: id, userId: viewer } });
  } else if ('matchId' in input) await matchAction(tx, event, viewer, sessionId, input, now);
  else {
    if (!ownsResource(viewer, event.ownerId)) return missing();
    await advanceStatus(tx, event, input.op, now);
  }
  return viewTournament(tx, viewer, id);
}

export async function applyTournamentResult(tx: Transaction, id: string) {
  const game = await tx.gameMatch.findUnique({ where: { id } });
  if (game?.phase !== 'RESULTS_PERSISTED') return;
  const assignment = await tx.tournamentMatch.findUnique({ where: { roomId: game.roomId }, select: { tournamentId: true, id: true } });
  if (!assignment) return;
  await lock(tx, assignment.tournamentId);
  const match = await tx.tournamentMatch.findUniqueOrThrow({ where: { id: assignment.id } });
  if (match.outcome !== 'PENDING' || match.roomId !== game.roomId) return;

  const event = await tx.tournament.findUniqueOrThrow({ where: { id: assignment.tournamentId } });
  const result = await tx.gameResult.findUniqueOrThrow({ where: { matchId: id } });
  const parsed = matchResults.parse(result.result);
  const entries = await entriesForMatch(tx, match);
  const seats = await tx.gameRoomMember.findMany({ where: { roomId: game.roomId } });
  const scores = entries.map((entry) => {
    const seat = seats.find((member) => member.userId === entry.userId);
    return seat ? parsed.scores[seat.id] : undefined;
  });
  const [a, b] = scores;
  if (a === undefined || b === undefined) throw Error('INVALID_TOURNAMENT_RESULT');
  const bracket = await tx.tournamentBracket.findUniqueOrThrow({ where: { id: match.bracketId } });
  const now = new Date();
  const draw = parsed.unscored || a === b;
  if (draw && bracket.kind === 'ELIMINATION' && event.tieBreak === 'REPLAY') {
    await tx.tournamentMatch.update({
      where: { id: match.id },
      data: { roomId: null, resultId: result.id, scheduledAt: now, dueAt: new Date(now.getTime() + event.matchWindow * 60_000) },
    });
    return;
  }
  const winnerId = draw && bracket.kind !== 'ELIMINATION' ? null : a >= b || draw ? entries[0].id : entries[1].id;
  await decide(tx, event, match, { winnerId, outcome: winnerId ? 'PLAYED' : 'DRAW', resultId: result.id }, now);
}

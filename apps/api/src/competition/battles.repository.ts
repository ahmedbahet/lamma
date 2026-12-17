import type { Transaction } from '@lamma/database';
import { mayUseFeature, ownsResource } from '@lamma/permissions';
import { matchResults, usernameKey, type BattleCreate, type TeamIntent } from '@lamma/validation';
import { createRoom, eligible, roomAction } from '../games/games.repository';
import { actor } from '../profiles/profiles.repository';
import { competitiveConfig } from './ranked';

async function lock(tx: Transaction, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'competition:' + key}, 0))`;
}

async function byUsername(tx: Transaction, username: string) {
  const profile = await tx.userProfile.findUnique({
    where: { normalizedUsername: usernameKey(username) },
    select: { userId: true },
  });
  if (!profile) throw Error('NOT_FOUND');
  return profile.userId;
}

export async function listTeams(tx: Transaction, viewer: string) {
  await eligible(tx, viewer, []);
  const rows = await tx.teamMember.findMany({
    where: {
      userId: viewer,
      team: { owner: {
        state: { in: ['ACTIVE', 'RESTRICTED'] },
        NOT: { restrictedFeatures: { hasSome: ['games', 'profile'] } },
        incomingBlocks: { none: { ownerId: viewer } },
        outgoingBlocks: { none: { targetId: viewer } },
      } },
    },
    orderBy: { teamId: 'desc' }, take: 50,
    include: { team: { include: { _count: { select: { members: { where: { acceptedAt: { not: null } } } } } } } },
  });
  return {
    items: rows.map(({ team, acceptedAt }) => ({
      id: team.id, name: team.name, owner: ownsResource(viewer, team.ownerId),
      accepted: !!acceptedAt, size: team._count.members,
    })),
  };
}

export async function manageTeam(tx: Transaction, viewer: string, input: TeamIntent) {
  await eligible(tx, viewer, []);
  if (input.op === 'create') {
    await lock(tx, 'teams:user:' + viewer);
    const existing = await tx.team.findUnique({
      where: { ownerId_requestId: { ownerId: viewer, requestId: input.requestId } },
    });
    if (existing) {
      if (existing.name !== input.name) throw Error('CONFLICT');
      return listTeams(tx, viewer);
    }
    if (await tx.team.count({ where: { ownerId: viewer } }) >= 10) throw Error('CONFLICT');
    await tx.team.create({
      data: { ownerId: viewer, requestId: input.requestId, name: input.name,
        members: { create: { userId: viewer, acceptedAt: new Date() } } },
    });
    return listTeams(tx, viewer);
  }

  await lock(tx, 'team:' + input.teamId);
  const team = await tx.team.findUnique({ where: { id: input.teamId }, include: { members: true } });
  const own = team?.members.find((row) => ownsResource(viewer, row.userId));
  if (!team || !own) throw Error('NOT_FOUND');
  if (input.op === 'invite') {
    if (!ownsResource(viewer, team.ownerId)) throw Error('NOT_FOUND');
    const target = await byUsername(tx, input.username);
    const peers = team.members.map((row) => row.userId);
    await eligible(tx, target, peers);
    if (!peers.includes(target)) {
      if (peers.length >= 3) throw Error('CONFLICT');
      await tx.teamMember.create({ data: { teamId: team.id, userId: target } });
    }
  } else if (input.op === 'accept') {
    const activeMembers = team.members.filter((member) => member.acceptedAt);
    await eligible(tx, viewer, activeMembers.map((member) => member.userId));
    await tx.teamMember.updateMany({ where: { teamId: team.id, userId: viewer, acceptedAt: null },
      data: { acceptedAt: new Date() } });
  } else if (ownsResource(viewer, team.ownerId)) {
    await tx.team.delete({ where: { id: team.id } });
  } else {
    await tx.teamMember.delete({ where: { teamId_userId: { teamId: team.id, userId: viewer } } });
  }
  return listTeams(tx, viewer);
}

function battleRules(mode: BattleCreate['mode']) {
  if (mode === 'PAIRS' || mode === 'SQUAD' || mode === 'DAILY') {
    return { slug: 'quick-reflex', version: '1',
      settings: { ...competitiveConfig('xo')!.settings, timerMs: 15000,
        limit: mode === 'PAIRS' ? 4 : mode === 'SQUAD' ? 6 : 2 } };
  }
  return { slug: 'xo', ...competitiveConfig('xo')! };
}

async function sides(tx: Transaction, viewer: string, input: BattleCreate, limit: number) {
  if (!('teamId' in input)) return [[viewer], [await byUsername(tx, input.opponent)]];
  const ids = [input.teamId, input.opponentTeamId].sort();
  if (ids[0] === ids[1]) throw Error('INVALID_INPUT');
  for (const id of ids) await lock(tx, 'team:' + id);
  const teams = await tx.team.findMany({
    where: { id: { in: ids } },
    include: { members: { where: { acceptedAt: { not: null } }, orderBy: { userId: 'asc' } } },
  });
  const a = teams.find((team) => team.id === input.teamId);
  const b = teams.find((team) => team.id === input.opponentTeamId);
  if (!a || !b || !ownsResource(viewer, a.ownerId)) throw Error('NOT_FOUND');
  if (a.members.length !== limit / 2 || b.members.length !== limit / 2) throw Error('CONFLICT');
  return [a.members.map((row) => row.userId), b.members.map((row) => row.userId)];
}

export async function createBattle(tx: Transaction, viewer: string, input: BattleCreate) {
  await lock(tx, 'battle:' + viewer + ':' + input.requestId);
  const prior = await tx.gameRoom.findUnique({
    where: { creatorId_requestId: { creatorId: viewer, requestId: input.requestId } },
    include: { battleMatch: true },
  });
  if (prior) {
    if (prior.battleMatch?.mode !== input.mode) throw Error('CONFLICT');
    await roomAction(tx, viewer, prior.id, { op: 'view' });
    return { roomId: prior.id };
  }
  const { slug, version, settings } = battleRules(input.mode);
  const players = await sides(tx, viewer, input, settings.limit);
  const roster = players.flat();
  if (new Set(roster).size !== roster.length) throw Error('INVALID_INPUT');
  for (const userId of roster) await eligible(tx, userId, roster);
  const room = await createRoom(tx, viewer, { requestId: input.requestId, slug, version, settings, kind: 'BATTLE' });
  if (!('roomId' in room)) throw Error('CONFLICT');
  const config = await tx.gameConfig.findUniqueOrThrow({
    where: { id: (await tx.gameRoom.findUniqueOrThrow({ where: { id: room.roomId } })).configId },
  });
  const members = await tx.gameRoomMember.createManyAndReturn({
    data: roster.filter((userId) => userId !== viewer).map((userId) => ({ userId, roomId: room.roomId })),
  });
  const challengeDay = input.mode === 'DAILY' ? new Date(new Date().toISOString().slice(0, 10)) : null;
  await tx.battleMatch.create({ data: {
    roomId: room.roomId, versionId: config.versionId, mode: input.mode, challengeDay,
    seats: { create: [{ id: room.memberId, userId: viewer }, ...members].map((member) => ({
      memberId: member.id, side: players[0]!.includes(member.userId!) ? 0 : 1,
    })) },
  } });
  return { roomId: room.roomId };
}

export function sideScores(seats: { memberId: string; side: number }[], scores: Record<string, number>) {
  const totals: [number, number] = [0, 0];
  for (const { memberId, side } of seats) {
    if (side === 0 || side === 1) totals[side] += scores[memberId] ?? 0;
  }
  return totals;
}

export async function listBattles(tx: Transaction, viewer: string) {
  if (!mayUseFeature(await actor(tx, viewer), 'games')) throw Error('DENIED');
  const memberships = await tx.gameRoomMember.findMany({
    where: { userId: viewer, leftAt: null, kicked: false },
    orderBy: { joinedAt: 'desc' }, select: { roomId: true },
  });
  const rows = await tx.battleMatch.findMany({
    where: { roomId: { in: memberships.map(({ roomId }) => roomId) } },
    include: { seats: true, room: { select: { phase: true, id: true } } },
    orderBy: { id: 'desc' }, take: 50,
  });
  const items = [];
  for (const row of rows) {
    try { await roomAction(tx, viewer, row.room.id, { op: 'view' }); }
    catch (error) {
      if (error instanceof Error && error.message === 'NOT_FOUND') continue;
      throw error;
    }
    const match = await tx.gameMatch.findUnique({ where: { roomId: row.roomId }, select: { id: true } });
    const result = match && await tx.gameResult.findUnique({ where: { matchId: match.id } });
    const score = matchResults.safeParse(result?.result);
    items.push({ roomId: row.roomId, mode: row.mode, phase: row.room.phase, createdAt: row.createdAt.toISOString(),
      scores: score.success && !score.data.unscored && row.seats.length ? sideScores(row.seats, score.data.scores) : null });
  }
  return { items };
}

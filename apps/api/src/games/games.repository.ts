import { matchResults } from '@lamma/validation';
import { track } from '@lamma/analytics';
import { events, gameMetrics } from '@lamma/event-contracts';
import type { RoomActivity } from '@lamma/validation';
function metric(
  tx: Transaction,
  aggregateId: string,
  name: (typeof gameMetrics)[keyof typeof gameMetrics],
) {
  return track({ name }, (payload) =>
    tx.outboxEvent.create({
      data: {
        aggregateId,
        correlationId: randomUUIDv7(),
        schemaVersion: 1,
        eventType: events.gameMetric,
        payload,
      },
    }),
  );
}
export async function recordActivity(
  tx: Transaction,
  id: string,
  guest: boolean,
  input: RoomActivity,
) {
  if (input.op === 'open') {
    const invite = await tx.gameInvite.findFirst({
      where: { codeHash: hash(input.code), revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!invite) return denied();
    const room = await lock(tx, invite.roomId);
    if (room.kind !== 'PRIVATE_CASUAL' || room.phase !== 'LOBBY') return denied();
    if (!guest)
      await eligible(
        tx,
        id,
        (await members(tx, room.id)).flatMap((m) => (m.userId ? [m.userId] : [])),
      );
    await metric(tx, room.id, gameMetrics.opened);
  } else {
    if (guest) return denied();
    const room = await lock(tx, input.roomId);
    if (room.replayKind !== 'challenge' || !ownsResource(id, room.creatorId)) return denied();
    await roomAction(tx, id, room.id, { op: 'view' });
    await metric(tx, room.id, gameMetrics.shared);
  }
}
import type { ReplayRequest } from '@lamma/validation';
export async function replayRoom(
  tx: Transaction,
  id: string,
  matchId: string,
  input: ReplayRequest,
) {
  const source = await tx.gameMatch.findUnique({ where: { id: matchId } });
  if (!source || source.phase !== 'RESULTS_PERSISTED') return denied();
  const old = await roomAction(tx, id, source.roomId, { op: 'view' });
  if (!('memberId' in old)) return denied();
  if (old.slug === 'compatibility' && input.kind === 'challenge') return denied();
  const created = await createRoom(tx, id, {
    requestId: input.requestId,
    kind: 'PRIVATE_CASUAL',
    slug: old.slug,
    version: old.version,
    settings: old.settings,
  });
  if (!('memberId' in created)) return denied();
  if (!created.code) {
    const retry = await lock(tx, created.roomId);
    if (
      retry.sourceMatchId !== matchId ||
      retry.replayKind !== input.kind ||
      retry.phase !== 'LOBBY' ||
      !created.members.some((m) => m.id === created.memberId && m.host)
    )
      return conflict();
    return describe(tx, created.roomId, created.memberId, await rotate(tx, created.roomId));
  }
  await tx.gameRoom.update({
    where: { id: created.roomId },
    data: { sourceMatchId: matchId, replayKind: input.kind },
  });
  return created;
}
import { historyPage } from '@lamma/validation';
export async function history(tx: Transaction, id: string, cursor?: string) {
  await eligible(tx, id, []);
  const rows = await tx.$queryRaw<
    { id: string; slug: string; score: number; date: Date }[]
  >`SELECT m.id,d.slug,(r.result->'scores'->>p.id::text)::float8 AS score,r.created_at AS date
FROM game_room_members p JOIN game_matches m ON m.room_id=p.room_id JOIN game_results r ON r.match_id=m.id
JOIN game_rooms g ON g.id=p.room_id JOIN game_configs c ON g.config_id=c.id JOIN game_versions v ON v.id=c.version_id JOIN game_definitions d ON d.id=v.definition_id
WHERE p.user_id=${id}::uuid AND p.left_at IS NULL AND m.phase='RESULTS_PERSISTED' AND (${cursor ?? null}::uuid IS NULL OR m.id<${cursor ?? null}::uuid)
AND NOT EXISTS (SELECT 1 FROM game_room_members peer JOIN user_blocks b ON (b.owner_id=p.user_id AND b.target_id=peer.user_id) OR (b.target_id=p.user_id AND b.owner_id=peer.user_id) WHERE peer.room_id=p.room_id AND peer.left_at IS NULL)
ORDER BY m.id DESC LIMIT 21`;
  return historyPage.parse({
    items: rows.slice(0, 20).map((r) => ({ ...r, date: r.date.toISOString() })),
    nextCursor: rows.length > 20 ? rows[19]!.id : null,
  });
}
export async function results(tx: Transaction, id: string, guest: boolean, matchId: string) {
  const match = await tx.gameMatch.findUnique({ where: { id: matchId } });
  if (!match || match.phase !== 'RESULTS_PERSISTED') return denied();
  await roomAction(tx, id, match.roomId, { op: 'view' }, guest);
  const row = await tx.gameResult.findUniqueOrThrow({ where: { matchId } });
  return matchResults.parse(row.result);
}
import { gameEvents } from '@lamma/event-contracts';
async function notice(tx: Transaction, aggregateId: string, eventType: string, memberId: string) {
  await tx.outboxEvent.create({
    data: {
      aggregateId,
      eventType,
      schemaVersion: 1,
      correlationId: randomUUIDv7(),
      payload: { scope: 'room', memberId },
    },
  });
}
import { randomUUIDv7, createHash, randomBytes, randomInt } from 'node:crypto';
import { questionContent, type Transaction, type database } from '@lamma/database';
import { gameWithQuestions, needsQuestions, resolveGame } from '@lamma/game-modules';
import { roomSettings, roomView, type CreateRoom, type RoomIntent } from '@lamma/validation';
import { allows, mayUseFeature, ownsResource } from '@lamma/permissions';
import { initialRating, isProvisional } from '../competition/rating';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const denied = (): never => {
  throw Error('NOT_FOUND');
};
const conflict = (): never => {
  throw Error('CONFLICT');
};
async function lock(tx: Transaction, id: string, readOnly = false) {
  // Concurrent viewers may share the row, but must still wait for roster mutations.
  if (readOnly) await tx.$queryRaw`SELECT id FROM game_rooms WHERE id=${id}::uuid FOR SHARE`;
  else await tx.$queryRaw`SELECT id FROM game_rooms WHERE id=${id}::uuid FOR UPDATE`;
  return (await tx.gameRoom.findUnique({ where: { id } })) ?? denied();
}
async function members(tx: Transaction, roomId: string) {
  return tx.gameRoomMember.findMany({
    where: { roomId, leftAt: null },
    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
  });
}
export async function eligible(tx: Transaction, id: string, others: string[], sessionId?: string) {
  const actor = await tx.user.findUnique({
    where: {
      id,
      ...(sessionId !== undefined && {
        sessions: { some: { id: sessionId, revokedAt: null, expiresAt: { gt: new Date() } } },
      }),
    },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (
    !actor ||
    !mayUseFeature(actor, 'games') ||
    (sessionId !== undefined && !mayUseFeature(actor, 'realtime'))
  ) return denied();
  const blocked =
    others.length &&
    (await tx.userBlock.findFirst({
      where: {
        OR: [
          { ownerId: id, targetId: { in: others } },
          { targetId: id, ownerId: { in: others } },
        ],
      },
    }));
  if (
    blocked ||
    others.some(
      (other) => other !== id && !allows(actor, 'invites', { ownerId: other, blocked: false }),
    )
  )
    denied();
}
async function battleInfo(
  tx: Transaction,
  roomId: string,
  roster: { id: string; userId: string | null }[],
) {
  const battle = await tx.battleMatch.findUnique({ where: { roomId }, include: { seats: true } });
  const rated = battle?.mode === 'RANKED' && battle.seasonId;
  const ratings = rated ? await tx.playerRating.findMany({
    where: { seasonId: rated, versionId: battle.versionId,
      userId: { in: roster.flatMap((player) => player.userId ? [player.userId] : []) } },
    include: { history: { orderBy: { id: 'desc' }, take: 25, select: { before: true, after: true } } },
  }) : [];
  return {
    mode: battle?.mode ?? 'TOURNAMENT',
    standings: roster.map((member, index) => {
      const row = ratings.find((item) => item.userId === member.userId);
      const firstNonWin = row?.history.findIndex((item) => item.after <= item.before) ?? 0;
      return {
        memberId: member.id,
        side: battle?.seats.find((seat) => seat.memberId === member.id)?.side ?? (roster.length === 2 ? index : null),
        rating: rated ? row?.rating ?? initialRating : null,
        provisional: Boolean(rated && isProvisional(row?.games ?? 0)),
        streak: firstNonWin < 0 ? row?.history.length ?? 0 : firstNonWin,
      };
    }),
  };
}
async function describe(
  tx: Transaction, roomId: string, memberId: string, code?: string,
  lockedRoster?: Awaited<ReturnType<typeof members>>,
) {
  const [room] = await tx.$queryRaw<{
    kind: string; phase: string; slug: string; version: string; settings: unknown; matchId: string | null;
  }[]>`
    SELECT r.kind, r.phase, d.slug, v.version, c.settings, m.id AS "matchId"
    FROM game_rooms r
    JOIN game_configs c ON c.id = r.config_id
    JOIN game_versions v ON v.id = c.version_id
    JOIN game_definitions d ON d.id = v.definition_id
    LEFT JOIN game_matches m ON m.room_id = r.id
    WHERE r.id = ${roomId}::uuid`;
  if (!room) return denied();
  const roster = lockedRoster ?? await members(tx, roomId);
  return roomView.parse({
    roomId,
    kind: room.kind,
    phase: room.phase,
    slug: room.slug,
    version: room.version,
    settings: room.settings,
    ...(code ? { code } : {}),
    memberId,
    matchId: room.matchId,
    ...(room.kind === 'BATTLE' && { battle: await battleInfo(tx, roomId, roster) }),
    members: roster.map(({ id, host, ready, nickname }) => ({
      id,
      host,
      ready,
      ...(nickname ? { nickname } : {}),
    })),
  });
}
async function rotate(tx: Transaction, roomId: string) {
  await tx.gameInvite.updateMany({
    where: { roomId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  const code = randomBytes(24).toString('base64url');
  await tx.gameInvite.create({
    data: { roomId, codeHash: hash(code), expiresAt: new Date(Date.now() + 3600000) },
  });
  return code;
}
export async function createRoom(
  tx: Transaction,
  userId: string,
  input: Omit<CreateRoom, 'kind'> & { kind: CreateRoom['kind'] | 'BATTLE' },
) {
  await eligible(tx, userId, []);
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${input.requestId},0))`;
  const existing = await tx.gameRoom.findUnique({
    where: { creatorId_requestId: { creatorId: userId, requestId: input.requestId } },
  });
  if (existing) return roomAction(tx, userId, existing.id, { op: 'view' });
  const definition =
    (await tx.gameDefinition.findFirst({ where: { slug: input.slug, enabled: true } })) ?? denied();
  const version =
    (await tx.gameVersion.findFirst({
      where: { definitionId: definition.id, version: input.version },
    })) ?? denied();
  resolveGame(definition.slug, version.version);
  if (definition.slug === 'compatibility' && input.kind !== 'PRIVATE_CASUAL') return denied();
  if (definition.slug === 'who-knows-me' && input.settings.rounds > 8) throw Error('INVALID_INPUT');
  if (
    definition.slug === 'egyptian-trivia' &&
    (input.settings.rounds !== 10 || input.settings.timerMs !== 15000)
  )
    throw Error('INVALID_INPUT');
  if (input.settings.limit < version.minPlayers || input.settings.limit > version.maxPlayers)
    throw Error('INVALID_INPUT');
  const config = await tx.gameConfig.create({
    data: { versionId: version.id, settings: input.settings },
  });
  const room = await tx.gameRoom.create({
    data: { creatorId: userId, requestId: input.requestId, configId: config.id, kind: input.kind },
  });
  const host = await tx.gameRoomMember.create({ data: { roomId: room.id, userId, host: true } });
  await metric(tx, room.id, gameMetrics.created);
  if (room.kind === 'PUBLIC_CASUAL')
    await tx.outboxEvent.create({ data: {
      aggregateId: room.id, correlationId: input.requestId,
      eventType: events.publicGameRoomOpened, schemaVersion: 1, payload: {},
    } });
  return describe(
    tx,
    room.id,
    host.id,
    input.kind === 'PRIVATE_CASUAL' ? await rotate(tx, room.id) : undefined,
  );
}
export async function assignBattleSeats(tx: Transaction, roomId: string, userIds: string[]) {
  const room = await lock(tx, roomId);
  if (room.kind !== 'BATTLE' || room.phase !== 'LOBBY') return denied();
  const roster = await members(tx, roomId);
  const peers = [...roster.flatMap(({ userId }) => userId ? [userId] : []), ...userIds];
  const config = await tx.gameConfig.findUniqueOrThrow({ where: { id: room.configId } });
  if (new Set(peers).size !== peers.length || peers.length !== roomSettings.parse(config.settings).limit)
    return conflict();
  for (const userId of userIds) await eligible(tx, userId, peers);
  return tx.gameRoomMember.createManyAndReturn({
    data: userIds.map((userId) => ({ userId, roomId })),
  });
}

export async function settleBattleLobby(tx: Transaction, roomId: string, allowStarted: boolean) {
  const room = await lock(tx, roomId);
  if (room.kind !== 'BATTLE') return denied();
  if (room.phase === 'STARTED' && !allowStarted) return conflict();
  if (room.phase === 'CLOSED' && await tx.gameMatch.findUnique({ where: { roomId } }))
    return conflict();
  const ready = (await members(tx, roomId)).filter((member) => member.ready);
  if (room.phase === 'LOBBY')
    await tx.gameRoom.update({ where: { id: roomId }, data: { phase: 'CLOSED' } });
  return ready;
}

async function transfer(tx: Transaction, roomId: string, former: string) {
  const successor = (await members(tx, roomId)).find((m) => m.id !== former && m.userId);
  if (!successor) return false;
  await tx.gameRoomMember.update({ where: { id: former }, data: { host: false } });
  await tx.gameRoomMember.update({ where: { id: successor.id }, data: { host: true } });
  await tx.gameInvite.updateMany({
    where: { roomId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await notice(tx, roomId, gameEvents.updated, successor.id);
  return true;
}
export async function disconnected(db: ReturnType<typeof database>, userId: string) {
  const hosts = await db.gameRoomMember.findMany({ where: { userId, host: true, leftAt: null } });
  for (const host of hosts)
    await db.$transaction(async (tx) => {
      const room = await lock(tx, host.roomId);
      if (
        room.phase === 'LOBBY' &&
        (await tx.gameRoomMember.findFirst({ where: { id: host.id, host: true } }))
      )
        await transfer(tx, room.id, host.id);
    });
}
export async function checkCode(tx: Transaction, roomId: string, code?: string) {
  if (
    !code ||
    !(await tx.gameInvite.findFirst({
      where: { roomId, codeHash: hash(code), revokedAt: null, expiresAt: { gt: new Date() } },
    }))
  )
    denied();
}
export async function chatInviteForRoom(
  tx: Transaction,
  userId: string,
  roomId: string,
  recipients: string[],
) {
  await eligible(tx, userId, recipients);
  const room = await lock(tx, roomId);
  if (room.kind !== 'PRIVATE_CASUAL' || room.phase !== 'LOBBY') return denied();
  const host = await tx.gameRoomMember.findFirst({
    where: { roomId, userId, host: true, leftAt: null },
  });
  if (!host) return denied();
  return (
    (await tx.gameInvite.findFirst({
      where: { roomId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    })) ?? denied()
  );
}

export async function enterFromChat(tx: Transaction, userId: string, inviteId: string) {
  const invite = (await tx.gameInvite.findUnique({ where: { id: inviteId } })) ?? denied();
  const result = await roomAction(tx, userId, invite.roomId, { op: 'join' }, false, invite.id);
  if (!('roomId' in result)) return denied();
  return { roomId: result.roomId };
}
import type { GuestIntent } from '@lamma/validation';
export async function guestEntry(tx: Transaction, id: string, guest: boolean, input: GuestIntent) {
  if (input.op === 'join') {
    const invite = await tx.gameInvite.findFirst({
      where: { codeHash: hash(input.code), revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!invite) return denied();
    const room = await roomAction(tx, id, invite.roomId, { op: 'join', code: input.code }, guest);
    if (!('memberId' in room) || room.kind !== 'PRIVATE_CASUAL') return denied();
    await tx.gameRoomMember.update({
      where: { id: room.memberId },
      data: { nickname: input.nickname },
    });
    return { roomId: room.roomId };
  }
  const room = await roomAction(tx, id, input.roomId, { op: 'view' }, guest);
  if (!('memberId' in room) || room.kind !== 'PRIVATE_CASUAL' || room.phase !== 'LOBBY')
    return denied();
  const answered = await tx.gameRoomMember.updateMany({
    where: { id: room.memberId, warmupAnswer: null },
    data: { warmupAnswer: input.option },
  });
  if (answered.count) await metric(tx, room.roomId, gameMetrics.warmup);
  return { roomId: room.roomId, correct: 6 };
}
// Lobby sockets are authorized against the same locked roster used for the view or ready write.
type LobbySocket = { userId: string | null; sessionId: string };
export async function roomAction(
  tx: Transaction,
  actor: string | LobbySocket,
  roomId: string,
  input: RoomIntent,
  guestSession = false,
  chatInviteId?: string,
) {
  const socket = typeof actor === 'string' ? undefined : actor;
  if (socket && (
    !socket.sessionId || socket.userId === undefined || (input.op !== 'view' && input.op !== 'ready')
  )) return denied();
  const userId = typeof actor === 'string' ? actor : actor.userId ?? actor.sessionId;
  const guest = socket ? socket.userId === null : guestSession;
  const room = await lock(tx, roomId, input.op === 'view');
  const roster = await members(tx, roomId);
  const otherIds = roster.flatMap((m) => (m.userId ? [m.userId] : []));
  if (guest) {
    if (room.kind !== 'PRIVATE_CASUAL' || !['join', 'view', 'ready', 'leave'].includes(input.op))
      return denied();
    const session = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM sessions WHERE id=${userId}::uuid AND user_id IS NULL AND revoked_at IS NULL AND expires_at>${new Date()}
       AND (${!socket} OR EXISTS (SELECT 1 FROM game_guests g WHERE g.id=sessions.id AND g.user_id IS NULL))
       FOR UPDATE`;
    if (!session.length) return denied();
  } else await eligible(tx, userId, otherIds, socket?.sessionId);
  const member = roster.find((m) => ownsResource(userId, guest ? m.guestId : m.userId));
  if (socket && (!member || member.kicked)) return denied();
  if (input.op === 'view')
    return member ? describe(tx, roomId, member.id, undefined, roster) : denied();
  if (room.phase !== 'LOBBY') return denied();
  if (room.kind === 'BATTLE' && (!member || !['join', 'ready', 'leave', 'start'].includes(input.op)))
    return denied();
  if (!['PUBLIC_CASUAL', 'PRIVATE_CASUAL', 'BATTLE'].includes(room.kind)) return denied();
  if (input.op === 'ready') {
    if (!member) return denied();
    // The exclusive room lock stabilizes the roster. Validate the view (including
    // settings) once and patch only the field returned by the guarded write.
    const view = await describe(tx, roomId, member.id, undefined, roster);
    const [saved] = await tx.gameRoomMember.updateManyAndReturn({
      where: {
        id: member.id, roomId, userId: member.userId, guestId: member.guestId,
        leftAt: null, kicked: false,
      },
      data: { ready: input.ready },
      select: { ready: true },
    });
    if (!saved) return denied();
    view.members.find((m) => m.id === member.id)!.ready = saved.ready;
    await notice(tx, roomId, gameEvents.updated, member.id);
    return view;
  }
  const config = await tx.gameConfig.findUniqueOrThrow({ where: { id: room.configId } });
  const settings = roomSettings.parse(config.settings);
  if (input.op === 'join') {
    if (
      chatInviteId &&
      !(await tx.gameInvite.findFirst({
        where: { id: chatInviteId, roomId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      }))
    )
      return denied();
    if (member) return describe(tx, roomId, member.id);
    if (room.kind === 'PRIVATE_CASUAL' && !chatInviteId) await checkCode(tx, roomId, input.code);
    if (roster.length >= settings.limit) conflict();
    if (guest) {
      const version = await tx.gameVersion.findUniqueOrThrow({ where: { id: config.versionId } });
      if (!version.guestsAllowed) return denied();
      const identity = await tx.gameGuest.upsert({
        where: { id: userId },
        create: { id: userId },
        update: {},
      });
      if (identity.userId) return denied();
    }
    const where = guest
      ? { roomId_guestId: { roomId, guestId: userId } }
      : { roomId_userId: { roomId, userId } };
    if ((await tx.gameRoomMember.findUnique({ where }))?.kicked) denied();
    const joined = await tx.gameRoomMember.upsert({
      where,
      create: guest ? { roomId, guestId: userId } : { roomId, userId },
      update: { leftAt: null, ready: false, joinedAt: new Date() },
    });
    await notice(tx, roomId, gameEvents.joined, joined.id);
    await metric(tx, roomId, gameMetrics.joined);
    return describe(tx, roomId, joined.id);
  }
  if (!member) return denied();
  let code: string | undefined;
  if (input.op === 'leave' || input.op === 'kick') {
    const target = input.op === 'kick' ? roster.find((m) => m.id === input.memberId) : member;
    if (!target || (input.op === 'kick' && (!member.host || target.host))) return denied();
    if (room.kind === 'BATTLE' || (target.host && !(await transfer(tx, roomId, target.id))))
      await tx.gameRoom.update({ where: { id: roomId }, data: { phase: 'CLOSED' } });
    await tx.gameRoomMember.update({
      where: { id: target.id },
      data: { host: false, leftAt: new Date(), kicked: input.op === 'kick' },
    });
    await notice(tx, roomId, gameEvents.left, target.id);
    if (input.op === 'leave') return { left: true as const };
  } else {
    if (!member.host) return denied();
    if (input.op === 'invite' || input.op === 'revoke') {
      if (room.kind !== 'PRIVATE_CASUAL') denied();
      if (input.op === 'invite') code = await rotate(tx, roomId);
      else
        await tx.gameInvite.updateMany({
          where: { roomId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
    } else if (input.op === 'start') {
      const version = await tx.gameVersion.findUniqueOrThrow({ where: { id: config.versionId } });
      const game = await tx.gameDefinition.findUniqueOrThrow({
        where: { id: version.definitionId },
      });
      if (
        !game.enabled || roster.length < version.minPlayers ||
        (room.kind === 'BATTLE' && roster.length !== settings.limit) ||
        roster.some((m) => !m.ready)
      )
        conflict();
      for (const id of otherIds) await eligible(tx, id, otherIds);
      resolveGame(game.slug, version.version);
      if (needsQuestions(game.slug)) {
        const content = await questionContent(
          tx,
          game.id,
          game.slug,
          process.env.NODE_ENV === 'production',
        );
        try {
          gameWithQuestions(game.slug, content).createInitialState(
            settings,
            roster.map(({ id }) => ({ id })),
            { now: 0, round: 1, phase: 'COUNTDOWN', random: () => 0.5 },
          );
        } catch {
          conflict();
        }
      }
      if (game.slug === 'who-knows-me')
        await tx.gameConfig.update({
          where: { id: config.id },
          data: { settings: { ...settings, rounds: roster.length } },
        });
      await tx.gameMatch.create({ data: { roomId, seed: randomInt(2147483647) } });
      await tx.gameRoom.update({ where: { id: roomId }, data: { phase: 'STARTED' } });
      await tx.gameInvite.updateMany({
        where: { roomId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }
  if (input.op === 'start') await notice(tx, roomId, gameEvents.updated, member.id);
  return describe(tx, roomId, member.id, code);
}

export async function popularGames(tx: Transaction) {
  const rows = await tx.$queryRaw<{ slug: string }[]>`
    SELECT d.slug
    FROM game_results r
    JOIN game_matches m ON m.id = r.match_id
    JOIN game_rooms room ON room.id = m.room_id
    JOIN game_configs c ON c.id = room.config_id
    JOIN game_versions v ON v.id = c.version_id
    JOIN game_definitions d ON d.id = v.definition_id
    WHERE d.enabled AND r.created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'
    GROUP BY d.slug
    HAVING COUNT(*) >= 3
    ORDER BY COUNT(*) DESC, d.slug
    LIMIT 6
  `;
  return rows.map(({ slug }) => slug);
}

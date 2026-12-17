import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { gameEvents } from '../../packages/event-contracts/src';
import { gameStream } from '../../apps/worker/src/game-stream';
import { fixture } from './profile-fixture';

it('keeps Quick Play tickets private and matches eligible accounts once by region and game', async () => {
  const f = await fixture();
  const path = 'matchmaking/tickets';
  const rooms = new Set<string>();
  try {
    const [a, b, blocked, regional, otherGame] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
      f.account(),
      f.account(),
    ]);
    await f.db.userBlock.create({ data: { ownerId: blocked.id, targetId: a.id } });
    const request = { requestId: randomUUIDv7(), slug: 'xo', region: 'eg' };
    const start = async (actor: typeof a, options = {}) => {
      const response = await actor.request(path, 'POST', { ...request, ...options });
      expect(response.status).toBe(200);
      return (await response.json()).data;
    };
    const first = await start(a);
    expect(first.status).toBe('WAITING');
    expect((await start(a)).id).toBe(first.id);
    expect((await b.request(path + '/' + first.id)).status).toBe(404);
    expect((await b.request(path + '/' + first.id, 'POST', { op: 'cancel' })).status).toBe(404);
    expect((await start(blocked, { requestId: randomUUIDv7() })).status).toBe('WAITING');
    expect((await start(regional, { requestId: randomUUIDv7(), region: 'mena' })).status).toBe(
      'WAITING',
    );
    expect(
      (await start(otherGame, { requestId: randomUUIDv7(), slug: 'quick-reflex' })).status,
    ).toBe('WAITING');
    const option = { requestId: randomUUIDv7() };
    const matched = await Promise.all([start(b, option), start(b, option)]);
    expect(matched.map((ticket) => ticket.status)).toEqual(['MATCHED', 'MATCHED']);
    const roomId = matched[0].roomId as string;
    rooms.add(roomId);
    expect(matched[1].roomId).toBe(roomId);
    expect((await start(a)).roomId).toBe(roomId);
    expect(await f.db.gameRoomMember.count({ where: { roomId } })).toBe(2);

    await f.db.matchmakingTicket.updateMany({
      where: { userId: regional.id },
      data: { expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 30000) },
    });
    const expired = await f.db.matchmakingTicket.findFirstOrThrow({
      where: { userId: regional.id },
    });
    const response = await regional.request(path + '/' + expired.id);
    expect((await response.json()).data.status).toBe('EXPIRED');
    const cancelled = await otherGame.request(
      path +
        '/' +
        (await f.db.matchmakingTicket.findFirstOrThrow({ where: { userId: otherGame.id } })).id,
      'POST',
      { op: 'cancel' },
    );
    expect((await cancelled.json()).data.status).toBe('CANCELLED');
  } finally {
    for (const id of rooms) {
      const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id } });
      await f.db.gameRoom.delete({ where: { id } });
      await f.db.gameConfig.delete({ where: { id: room.configId } });
    }
    await f.close();
  }
}, 30000);

it('widens ranked searches on polling and reserves the battle room for matched accounts', async () => {
  const f = await fixture();
  const path = 'matchmaking/tickets';
  const users: string[] = [];
  let roomId: string | undefined;
  let matchId: string | undefined;
  let resultId: string | undefined;
  let stream: ReturnType<typeof gameStream> | undefined;
  try {
    const [a, b, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
    users.push(a.id, b.id, outsider.id);
    const firstId = randomUUIDv7();
    const secondId = randomUUIDv7();
    const join = (actor: typeof a, requestId: string) =>
      actor.request(path, 'POST', { requestId, slug: 'xo', region: 'eg', ranked: true });
    const first = await join(a, firstId);
    expect(first.status).toBe(200);
    expect((await first.json()).data.status).toBe('WAITING');
    const version = await f.db.gameVersion.findFirstOrThrow({
      where: { definitionId: (await f.db.gameDefinition.findUniqueOrThrow({ where: { slug: 'xo' } })).id },
    });
    const season = await f.db.season.findFirstOrThrow({
      where: { startsAt: { lte: new Date() }, endsAt: { gt: new Date() } },
    });
    await f.db.playerRating.create({
      data: { userId: a.id, versionId: version.id, seasonId: season.id, rating: 1400 },
    });
    const second = await join(b, secondId);
    expect(second.status).toBe(200);
    expect((await second.json()).data.status).toBe('WAITING');
    const extended = new Date(Date.now() - 11000);
    await f.db.matchmakingTicket.update({ where: { id: firstId }, data: { createdAt: extended } });
    const found = await b.request(path + '/' + secondId);
    expect(found.status).toBe(200);
    const { data } = await found.json();
    roomId = data.roomId ?? undefined;
    expect(data).toMatchObject({ ranked: true, status: 'MATCHED' });
    expect(roomId).toBeTruthy();
    const battle = await f.db.battleMatch.findUniqueOrThrow({ where: { roomId } });
    expect(battle).toMatchObject({ mode: 'RANKED', versionId: version.id, seasonId: season.id });
    expect((await outsider.request('rooms/' + roomId, 'POST', { op: 'join' })).status).toBe(404);
    const members = await f.db.gameRoomMember.findMany({ where: { roomId } });
    expect(members).toHaveLength(2);
    expect((await a.request('rooms/' + roomId, 'POST', { op: 'ready', ready: true })).status).toBe(200);
    expect((await b.request('rooms/' + roomId, 'POST', { op: 'ready', ready: true })).status).toBe(200);
    expect((await a.request('rooms/' + roomId, 'POST', { op: 'start' })).status).toBe(200);
    const match = await f.db.gameMatch.findUniqueOrThrow({ where: { roomId } });
    matchId = match.id;
    const result = await f.db.gameResult.create({
      data: {
        matchId, idempotencyKey: 'match:' + matchId,
        result: { scores: Object.fromEntries(members.map((member) => [member.id, member.userId === a.id ? 1 : 0])) },
      },
    });
    resultId = result.id;
    await f.db.gameMatch.update({ where: { id: matchId }, data: { phase: 'RESULTS_PERSISTED' } });
    const event = {
      aggregateId: matchId, correlationId: randomUUIDv7(), eventType: gameEvents.finished,
      schemaVersion: 1, payload: { scope: 'match', stateVersion: 1 },
    };
    await f.db.outboxEvent.createMany({ data: [event, event] });
    stream = gameStream(f.db, process.env.REDIS_URL!, matchId);
    await stream.poll();
    const ratings = await f.db.playerRating.findMany({
      where: { userId: { in: [a.id, b.id] }, seasonId: season.id, versionId: version.id },
    });
    expect(ratings.map((rating) => rating.games)).toEqual([1, 1]);
    expect(ratings.find((rating) => rating.userId === a.id)?.rating).toBe(1408);
    expect(ratings.find((rating) => rating.userId === b.id)?.rating).toBe(1192);
    expect(await f.db.ratingHistory.count({ where: { resultId } })).toBe(2);
    for (let n = 0; n < 2; n++) {
      const board = await a.request('competition/leaderboard?slug=xo&seasonId=' + season.id);
      expect(board.status).toBe(200);
      const page = (await board.json()).data;
      expect(page.items).toEqual(expect.arrayContaining([
        expect.objectContaining({ username: a.username, rating: 1408, provisional: true }),
      ]));
    }
    await f.db.userBlock.create({ data: { ownerId: a.id, targetId: b.id } });
    const privateBoard = await a.request('competition/leaderboard?slug=xo');
    expect(((await privateBoard.json()).data.items as { username: string }[]).map((item) => item.username)).not.toContain(b.username);
  } finally {
    await stream?.close();
    if (matchId) {
      await f.db.outboxEvent.deleteMany({ where: { aggregateId: matchId } });
      if (resultId) {
        await f.db.ratingHistory.deleteMany({ where: { resultId } });
        await f.db.gameResult.delete({ where: { id: resultId } });
      }
      await f.db.gameMatch.delete({ where: { id: matchId } });
    }
    await f.db.matchmakingTicket.deleteMany({ where: { userId: { in: users } } });
    if (roomId) {
      const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await f.db.battleMatch.delete({ where: { roomId } });
      await f.db.gameRoom.delete({ where: { id: roomId } });
      await f.db.gameConfig.delete({ where: { id: room.configId } });
    }
    await f.db.leaderboardEntry.deleteMany({ where: { rating: { userId: { in: users } } } });
    await f.db.playerRating.deleteMany({ where: { userId: { in: users } } });
    await f.close();
  }
}, 30000);

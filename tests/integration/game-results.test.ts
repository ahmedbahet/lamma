import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { catalog } from './game-fixture';
import { register } from '../../packages/game-modules/registry';
import { Runtime } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
import { gameEvents } from '../../packages/event-contracts/src';
it('persists exactly one finish and returns only the authorized final scores', async () => {
  const f = await fixture(),
    db = f.db,
    c = await catalog(db),
    slug = c.definition.slug;
  const redis = new Redis(process.env.REDIS_URL!);
  let now = 0;
  const owner = new Runtime(db, redis, () => now, 15000);
  register({
    id: slug,
    version: '1',
    createInitialState: (_, players) => ({ players, done: false }),
    validateAction: () => ({ valid: true }),
    applyAction: (s) => s,
    onDeadline: (s) => ({ ...(s as object), done: true }),
    getPlayerView: () => ({}),
    getResult: (s) => {
      const { players, done } = s as { players: { id: string }[]; done: boolean };
      return done ? { scores: Object.fromEntries(players.map((p) => [p.id, 3])) } : null;
    },
  });
  try {
    const [a, b, x] = await Promise.all([f.account(), f.account(), f.account()]);
    const input = {
      requestId: randomUUIDv7(),
      slug,
      version: '1',
      kind: 'PUBLIC_CASUAL',
      settings: {
        limit: 2,
        rounds: 1,
        timerMs: 1000,
        categories: [],
        difficulty: 'easy',
        chat: false,
        spectators: false,
      },
    };
    const room = (await (await a.request('rooms', 'POST', input)).json()).data;
    const path = 'rooms/' + room.roomId;
    const peer = (await (await b.request(path, 'POST', { op: 'join' })).json()).data;
    await Promise.all([a, b].map((u) => u.request(path, 'POST', { op: 'ready', ready: true })));
    const matchId = (await (await a.request(path, 'POST', { op: 'start' })).json()).data.matchId;
    const results = 'matches/' + matchId + '/results';
    expect((await a.request(results)).status).toBe(404);
    await owner.acquire(matchId);
    for (now of [3000, 4000, 4000, 5500]) await owner.advance(matchId);
    const writes = await Promise.all(Array.from({ length: 8 }, () => owner.persist(matchId)));
    expect(writes.filter(Boolean)).toHaveLength(1);
    expect(await db.gameResult.count({ where: { matchId } })).toBe(1);
    expect(
      await db.outboxEvent.count({
        where: { aggregateId: matchId, eventType: gameEvents.finished },
      }),
    ).toBe(1);
    expect((await (await a.request(results)).json()).data).toEqual({
      scores: { [room.memberId]: 3, [peer.memberId]: 3 },
    });
    expect((await x.request(results)).status).toBe(404);
    const history = async () => (await (await a.request('matches/history')).json()).data.items;
    expect(await history()).toMatchObject([{ id: matchId, slug, score: 3 }]);
    expect((await (await x.request('matches/history')).json()).data.items).toEqual([]);
    const replay = 'matches/' + matchId + '/replay',
      body = { requestId: randomUUIDv7(), kind: 'challenge' };
    expect((await x.request(replay, 'POST', body)).status).toBe(404);
    const attempts = await Promise.all([
      b.request(replay, 'POST', body),
      b.request(replay, 'POST', body),
    ]);
    const rooms = await Promise.all(attempts.map(async (r) => (await r.json()).data));
    expect(rooms[0].roomId).toBe(rooms[1].roomId);
    expect(await db.gameRoom.findUnique({ where: { id: rooms[0].roomId } })).toMatchObject({
      creatorId: b.id,
      sourceMatchId: matchId,
      replayKind: 'challenge',
      kind: 'PRIVATE_CASUAL',
    });
    await db.userBlock.create({ data: { ownerId: b.id, targetId: a.id } });
    expect((await a.request(replay, 'POST', body)).status).toBe(404);
    expect(await history()).toEqual([]);
    expect((await a.request(results)).status).toBe(404);
  } finally {
    await owner.close();
    redis.disconnect();
    await c.close();
    await f.close();
  }
}, 30000);

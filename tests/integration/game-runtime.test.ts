import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { matchFixture } from './game-fixture';
import { register, resolveGame } from '../../packages/game-modules/registry';
import { Runtime, recover } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
it('fences a stalled owner and replays an action tail after a periodic snapshot', async () => {
  const slug = randomUUIDv7(),
    f = await matchFixture(slug);
  register({
    id: slug,
    version: '1',
    createInitialState: () => [],
    validateAction: () => ({ valid: true }),
    applyAction: (s, _, a, c) => [...(s as unknown[]), a, c.random()],
    onDeadline: (s) => s,
    getPlayerView: () => ({}),
    getResult: () => null,
  });
  const redis = new Redis(process.env.REDIS_URL!);
  let now = 1000;
  const a = new Runtime(f.db, redis, () => now),
    b = new Runtime(f.db, redis, () => now);
  const id = f.match.id;
  try {
    expect(await a.acquire(id)).toBe(true);
    expect(await b.acquire(id)).toBe(false);
    now = 4000;
    let frame = await a.advance(id);
    for (let i = 0; i < 5; i++)
      frame = await a.advance(id, {
        playerId: f.players[0]!.id,
        actionId: randomUUIDv7(),
        stateVersion: frame.stateVersion,
        action: i,
      });
    expect(await f.db.gameSnapshot.count({ where: { matchId: id } })).toBe(2);
    await redis.pexpire('game:lease:' + id, 1);
    await new Promise((r) => setTimeout(r, 20));
    expect(await b.acquire(id)).toBe(true);
    await expect(a.advance(id)).rejects.toThrow('LEASE_LOST');
    const match = await f.db.gameMatch.findUniqueOrThrow({ where: { id } });
    expect(await recover(f.db, match, resolveGame(slug, '1'))).toEqual(frame);
    now = 64000;
    expect((await b.advance(id)).phase).toBe('ROUND_RESOLVING');
  } finally {
    await a.close();
    await b.close();
    redis.disconnect();
    await f.close();
  }
}, 30000);

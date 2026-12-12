import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { matchFixture } from './game-fixture';
import { register, resolveGame } from '../../packages/game-modules/registry';
import { Runtime, playerSnapshot } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
import { skillView } from '../../packages/validation/src/games';

it.each(['memory-match', 'quick-reflex'])(
  'filters %s through the real runtime snapshot',
  async (slug) => {
    const alias = randomUUIDv7();
    const f = await matchFixture(alias);
    register({ ...resolveGame(slug, '1'), id: alias });
    const redis = new Redis(process.env.REDIS_URL!);
    let now = 1000;
    const runtime = new Runtime(f.db, redis, () => now);
    const sessions = await Promise.all(
      f.users.map((user) =>
        f.db.session.create({
          data: {
            userId: user.id,
            tokenHash: randomUUIDv7(),
            deviceHash: randomUUIDv7(),
            expiresAt: new Date(Date.now() + 60000),
          },
        }),
      ),
    );
    try {
      expect(await runtime.acquire(f.match.id)).toBe(true);
      now = 4000;
      await runtime.advance(f.match.id);
      for (const session of sessions) {
        const snapshot = await f.db.$transaction((tx) =>
          playerSnapshot(tx, f.match.id, session.id),
        );
        const view = skillView.parse(snapshot.view);
        if (slug === 'quick-reflex') {
          expect(snapshot.deadline).toBeNull();
          expect(view).toEqual({ cue: null, responded: false, finished: false });
        } else {
          expect('tiles' in view && view.tiles.every((tile) => tile.value === null)).toBe(true);
        }
      }
    } finally {
      await runtime.close();
      redis.disconnect();
      await f.db.session.deleteMany({
        where: { id: { in: sessions.map((session) => session.id) } },
      });
      await f.close();
    }
  },
  30000,
);

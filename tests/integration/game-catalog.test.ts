import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('publishes popular slugs without exposing private match history', async () => {
  const f = await fixture();
  const rooms: { roomId: string; configId: string }[] = [];
  try {
    const [owner, visitor] = await Promise.all([f.account(), f.account()]);
    for (let i = 0; i < 3; i++) {
      const res = await owner.request('rooms', 'POST', {
        requestId: randomUUIDv7(),
        slug: 'xo',
        version: '1',
        kind: 'PRIVATE_CASUAL',
        settings: {
          rounds: 1,
          timerMs: 5000,
          limit: 2,
          categories: [],
          difficulty: 'easy',
          spectators: false,
          chat: false,
        },
      });
      expect(res.status).toBe(200);
      const { roomId, memberId } = (await res.json()).data;
      const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      rooms.push({ roomId, configId: room.configId });
      const match = await f.db.gameMatch.create({
        data: { roomId, seed: i, phase: 'RESULTS_PERSISTED' },
      });
      await f.db.gameResult.create({
        data: {
          matchId: match.id,
          idempotencyKey: match.id,
          result: { scores: { [memberId]: 1 } },
        },
      });
    }
    const publicResponse = await fetch(f.base + 'games/popular');
    expect(publicResponse.status).toBe(200);
    const body = await publicResponse.json();
    expect(body.data.slugs).toContain('xo');
    expect(Object.keys(body.data)).toEqual(['slugs']);
    const mine = await (await owner.request('matches/history')).json();
    const theirs = await (await visitor.request('matches/history')).json();
    expect(mine.data.items).toHaveLength(3);
    expect(theirs.data.items).toHaveLength(0);
  } finally {
    for (const { roomId, configId } of rooms) {
      await f.db.gameMatch.deleteMany({ where: { roomId } });
      await f.db.gameRoom.delete({ where: { id: roomId } });
      await f.db.gameConfig.delete({ where: { id: configId } });
    }
    await f.close();
  }
}, 30000);

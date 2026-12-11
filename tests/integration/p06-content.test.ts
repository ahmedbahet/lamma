import { expect, it } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
import { p06Slugs } from '../../packages/game-modules/p06-fixtures';
import { resolveGame } from '../../packages/game-modules/registry';
import { Runtime, recover } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
if (existsSync('.env')) process.loadEnvFile('.env');

it.each(p06Slugs)(
  'loads pending %s seed content into an authoritative snapshot',
  async (slug) => {
    const db = database();
    const redis = new Redis(process.env.REDIS_URL!);
    const runtime = new Runtime(db, redis, () => 1000);
    const definition = await db.gameDefinition.findUniqueOrThrow({ where: { slug } });
    const version = await db.gameVersion.findFirstOrThrow({
      where: { definitionId: definition.id, version: '1' },
    });
    const users = await db.user.createManyAndReturn({
      data: [{ state: 'ACTIVE' }, { state: 'ACTIVE' }],
    });
    const config = await db.gameConfig.create({
      data: { versionId: version.id, settings: { rounds: 2, timerMs: 15000, categories: [] } },
    });
    const room = await db.gameRoom.create({
      data: {
        creatorId: users[0]!.id,
        requestId: randomUUIDv7(),
        configId: config.id,
        kind: 'PRIVATE_CASUAL',
        phase: 'STARTED',
      },
    });
    const players = await db.gameRoomMember.createManyAndReturn({
      data: users.map((u, i) => ({ roomId: room.id, userId: u.id, host: i === 0 })),
    });
    const match = await db.gameMatch.create({ data: { roomId: room.id, seed: 123 } });
    try {
      expect(
        await db.questionBank.count({
          where: {
            definitionId: definition.id,
            status: 'pending_review',
            importKey: { startsWith: 'p06-' },
          },
        }),
      ).toBe(20);
      expect(await runtime.acquire(match.id)).toBe(true);
      const stored = await db.gameMatch.findUniqueOrThrow({ where: { id: match.id } });
      const game = resolveGame(slug, '1');
      const frame = await recover(db, stored, game);
      const view = game.getPlayerView(frame.state, players[0]!.id);
      expect(view).not.toHaveProperty('correct');
      expect(view).not.toHaveProperty('accepted');
    } finally {
      await runtime.close();
      redis.disconnect();
      await db.gameMatch.deleteMany({ where: { roomId: room.id } });
      await db.gameRoom.delete({ where: { id: room.id } });
      await db.gameConfig.delete({ where: { id: config.id } });
      await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
      await db.$disconnect();
    }
  },
  30000,
);

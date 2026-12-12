import { expect, it } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { questionContent } from '../../packages/database/src';
import { socialCatalog } from '../../packages/game-modules/social-content';
import { resolveGame } from '../../packages/game-modules/registry';
import { partyView, roomView } from '../../packages/validation/src';
import { Runtime, recover } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';

it.each(socialCatalog)(
  'runs seeded $id through the room API and runtime',
  async (game) => {
    const f = await fixture();
    const redis = new Redis(process.env.REDIS_URL!);
    const runtime = new Runtime(f.db, redis, () => 1000);
    let roomId: string | undefined;
    try {
      const definition = await f.db.gameDefinition.findUniqueOrThrow({ where: { slug: game.id } });
      const seeds = await f.db.questionBank.findMany({
        where: { definitionId: definition.id, importKey: { startsWith: 'p07-' } },
      });
      expect(seeds.length).toBeGreaterThanOrEqual(2);
      expect(seeds.every((seed) => seed.status === 'pending_review')).toBe(true);
      for (const seed of seeds) {
        const translations = await f.db.questionTranslation.findMany({
          where: { questionId: seed.id },
        });
        expect(translations.map(({ locale }) => locale).sort()).toEqual(['ar-EG', 'en']);
      }
      expect(await questionContent(f.db, definition.id, game.id, true)).toEqual([]);
      await f.db.$transaction(async (tx) => {
        await tx.questionBank.update({
          where: { id: seeds[0]!.id },
          data: { status: 'approved', reviewedAt: new Date('2026-01-01T00:00:00Z') },
        });
        expect(await questionContent(tx, definition.id, game.id, true)).toHaveLength(1);
        await tx.questionBank.update({
          where: { id: seeds[0]!.id },
          data: { status: 'pending_review', reviewedAt: null },
        });
      });

      const accounts = await Promise.all(
        Array.from({ length: game.minPlayers }, () => f.account()),
      );
      const host = accounts[0]!;
      const input = {
        slug: game.id,
        version: '1',
        kind: 'PRIVATE_CASUAL',
        requestId: randomUUIDv7(),
        settings: {
          rounds: 2,
          timerMs: 15000,
          limit: game.maxPlayers,
          categories: [],
          difficulty: 'easy',
          chat: false,
          spectators: false,
        },
      };
      if (game.id === 'compatibility') {
        const publicRoom = await host.request('rooms', 'POST', { ...input, kind: 'PUBLIC_CASUAL' });
        expect(publicRoom.status).toBe(404);
      }
      const response = await host.request('rooms', 'POST', input);
      expect(response.ok).toBe(true);
      const room = roomView.parse((await response.json()).data);
      roomId = room.roomId;
      const path = 'rooms/' + roomId;
      expect(room.settings.limit).toBe(game.maxPlayers);
      for (const account of accounts.slice(1)) {
        expect((await account.request(path, 'POST', { op: 'join', code: room.code })).ok).toBe(
          true,
        );
      }
      for (const account of accounts) {
        expect((await account.request(path, 'POST', { op: 'ready', ready: true })).ok).toBe(true);
      }
      expect((await host.request(path, 'POST', { op: 'start' })).ok).toBe(true);
      const match = await f.db.gameMatch.findUniqueOrThrow({ where: { roomId } });
      expect(await runtime.acquire(match.id)).toBe(true);
      const stored = await f.db.gameMatch.findUniqueOrThrow({ where: { id: match.id } });
      const module = resolveGame(game.id, '1');
      const snapshot = await recover(f.db, stored, module);
      const members = await f.db.gameRoomMember.findMany({ where: { roomId } });
      for (const member of members) {
        const view = partyView.parse(module.getPlayerView(snapshot.state, member.id));
        expect(view.correct).toBeUndefined();
        expect(view.social?.summary).toBeUndefined();
        if (game.id === 'most-likely-to') expect(view.social?.options).toEqual([]);
        if (game.id === 'compatibility') expect(view.social?.options).toBeUndefined();
      }
    } finally {
      await runtime.close();
      redis.disconnect();
      if (roomId) {
        const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
        await f.db.gameMatch.deleteMany({ where: { roomId } });
        await f.db.gameRoom.delete({ where: { id: roomId } });
        await f.db.gameConfig.delete({ where: { id: room.configId } });
      }
      await f.close();
    }
  },
  30000,
);

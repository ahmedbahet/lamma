import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { roomAction } from './games.repository';

it('shares read locks only for authorized views and reuses their locked roster', async () => {
  const guestId = randomUUIDv7(), roomId = randomUUIDv7(), id = randomUUIDv7();
  const member = { id, guestId, host: false, ready: false };
  const settings = { limit: 10, rounds: 2, timerMs: 20000, categories: [], difficulty: 'easy',
    spectators: false, chat: false };
  const room = { configId: randomUUIDv7(), kind: 'PRIVATE_CASUAL', phase: 'LOBBY' };
  const statements: string[] = [];
  const findMany = vi.fn(async () => [member]);
  const tx = {
    gameRoom: { findUnique: async () => room },
    gameRoomMember: { findMany },
    gameConfig: { findUniqueOrThrow: async () => ({ settings }) },
    $queryRaw: async (parts: TemplateStringsArray) => {
      const sql = parts.join('?');
      statements.push(sql);
      if (sql.includes('FROM sessions')) return [{ id: guestId }];
      if (sql.includes('JOIN game_configs')) return [{
        ...room, slug: 'draw-and-guess', version: '1', matchId: null,
        settings,
      }];
      return [{ id: roomId }];
    },
  } as never;
  const result = await roomAction(tx, guestId, roomId, { op: 'view' }, true);
  expect(statements[0]).toContain('FOR SHARE');
  expect(statements[1]).toContain('FOR UPDATE');
  expect(statements[1]).toContain('user_id IS NULL AND revoked_at IS NULL AND expires_at>');
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(result).toMatchObject({ memberId: id, members: [{ id, ready: false, host: false }] });
  expect(JSON.stringify(result)).not.toContain(guestId);
  findMany.mockResolvedValue([]);
  await expect(roomAction(tx, guestId, roomId, { op: 'view' }, true)).rejects.toThrow('NOT_FOUND');
  expect(statements.filter(s => s.includes('JOIN game_configs'))).toHaveLength(1);
  statements.length = 0;
  await expect(roomAction(tx, guestId, roomId, { op: 'ready', ready: true }, true)).rejects.toThrow('NOT_FOUND');
  expect(statements[0]).toContain('FOR UPDATE');
});

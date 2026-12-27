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

it('validates Ready from the locked roster and writes only for its current seat', async () => {
  const roomId = randomUUIDv7();
  const guestId = randomUUIDv7();
  const id = randomUUIDv7();
  const room = { configId: randomUUIDv7(), kind: 'PRIVATE_CASUAL', phase: 'LOBBY' };
  const settings = {
    limit: 10, rounds: 2, timerMs: 20000, categories: [], difficulty: 'easy',
    spectators: false, chat: false,
  };
  const findMany = vi.fn(async () => [
    { id, userId: null, guestId, host: false, ready: false },
    { id: randomUUIDv7(), userId: randomUUIDv7(), guestId: null, host: true, ready: false },
  ]);
  const save = vi.fn(async () => [{ ready: true }]);
  const publish = vi.fn();
  const tx = {
    gameRoom: { findUnique: async () => room },
    gameRoomMember: { findMany, updateManyAndReturn: save },
    outboxEvent: { create: publish },
    $queryRaw: async (parts: TemplateStringsArray) => {
      const sql = parts.join('?');
      if (sql.includes('FROM sessions')) return [{ id: guestId }];
      if (sql.includes('JOIN game_configs')) return [{
        ...room, settings, slug: 'draw-and-guess', version: '1', matchId: null,
      }];
      expect(sql).toContain('FOR UPDATE');
      return [{ id: roomId }];
    },
  } as never;
  const ready = () => roomAction(tx, guestId, roomId, { op: 'ready', ready: true }, true);
  expect(await ready()).toMatchObject({ memberId: id, members: [{ id, ready: true }, { ready: false }] });
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith({
    where: { id, roomId, guestId, userId: null, leftAt: null, kicked: false },
    data: { ready: true },
    select: { ready: true },
  });
  expect(publish).toHaveBeenCalledTimes(1);
  save.mockResolvedValueOnce([]);
  await expect(ready()).rejects.toThrow('NOT_FOUND');
  expect(publish).toHaveBeenCalledTimes(1);
  settings.limit = 0;
  await expect(ready()).rejects.toThrow();
  expect(save).toHaveBeenCalledTimes(2);
  expect(publish).toHaveBeenCalledTimes(1);
});

import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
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

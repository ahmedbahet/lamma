import { randomUUIDv7 } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, it } from 'vitest';
import { events, roomActivityChanged } from '../../packages/event-contracts/src';
import { attach } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';
import { fixture } from './profile-fixture';

it('delivers a room-scoped notice and recovers one encrypted message after repeated socket sends', async () => {
  const f = await fixture();
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Invalid address');
  const rt = attach(server, f.db, process.env.REDIS_URL!);
  const [host, peer, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
  const sockets = [host, peer, outsider].map(({ cookie }) =>
    connect(`http://127.0.0.1:${address.port}`, cookie),
  );
  try {
    await Promise.all(
      sockets.map((socket) => new Promise<void>((resolve) => socket.once('connect', resolve))),
    );
    const create = await host.request('social-rooms', 'POST', {
      clientId: randomUUIDv7(),
      kind: 'PUBLIC',
      title: 'Synthetic socket room',
      description: '',
      language: 'ar-EG',
    });
    const { id: roomId } = (await create.json()).data as { id: string };
    const joinedAt = new Date(Date.now() - 1000);
    await f.db.socialRoomMember.update({
      where: { roomId_userId: { roomId, userId: host.id } },
      data: { joinedAt },
    });
    await f.db.socialRoomMember.create({
      data: { roomId, userId: peer.id, joinedAt, role: { create: { access: 'LISTENER' } } },
    });
    const [hostSocket, peerSocket, outsiderSocket] = sockets;
    const raw = {
      roomId,
      clientId: randomUUIDv7(),
      content: { kind: 'TEXT', text: 'حديث تجريبي' },
    };
    const sent = (socket: typeof hostSocket, input: unknown) =>
      socket!.timeout(4000).emitWithAck(events.roomActivitySubmit, input);
    expect(await sent(outsiderSocket, raw)).toEqual({ ok: false, code: 'DENIED' });
    const notice = new Promise<unknown>((resolve) =>
      peerSocket!.once(events.roomActivityChanged, resolve),
    );
    const receipts = await Promise.all([sent(hostSocket, raw), sent(hostSocket, raw)]);
    expect(receipts[0]).toMatchObject({ ok: true });
    expect(receipts[0]).toEqual(receipts[1]);
    const event = await notice;
    expect(roomActivityChanged.parse(event)).toMatchObject({ aggregateId: roomId, payload: {} });
    const stored = await f.db.socialRoomEvent.findMany({
      where: { roomId, clientId: raw.clientId },
    });
    expect(stored).toHaveLength(1);
    expect(Buffer.from(stored[0]!.encryptedText!).includes(Buffer.from(raw.content.text))).toBe(
      false,
    );
    const activity = 'social-rooms/' + roomId + '/activity';
    expect((await outsider.request(activity)).status).toBe(404);
    const history = await (await peer.request(activity)).json();
    expect(history.data.items).toEqual([expect.objectContaining({ text: raw.content.text })]);
    expect(
      (
        await host.request('social-rooms/' + roomId + '/actions', 'POST', {
          op: 'chat',
          enabled: false,
        })
      ).status,
    ).toBe(200);
    const reaction = {
      roomId,
      clientId: randomUUIDv7(),
      content: { kind: 'REACTION', reaction: '👏' },
    };
    expect(await sent(peerSocket, reaction)).toEqual({ ok: false, code: 'DENIED' });
  } finally {
    sockets.forEach((socket) => socket.close());
    await rt.close();
    await f.db.socialRoom.deleteMany({ where: { createdById: host.id } });
    await f.close();
  }
}, 20000);

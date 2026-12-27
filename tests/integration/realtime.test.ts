import { expect, it } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fixture } from './profile-fixture';
import { attach, userRoom } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';
export async function gatewayFixture() {
  const f = await fixture();
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Invalid address');
  const gateway = attach(server, f.db, process.env.REDIS_URL!);
  const url = 'http://127.0.0.1:' + address.port;
  return {
    ...f,
    io: gateway.io,
    url,
    async close() {
      await gateway.close();
      await f.close();
    },
  };
}
it('denies forged sessions and origins, ignores guessed rooms and disconnects on logout', async () => {
  const f = await gatewayFixture();
  try {
    const [a, b] = await Promise.all([f.account(), f.account()]);
    for (const bad of [
      () => connect(f.url, 'lamma=fake'),
      () => connect(f.url, a.cookie, 'https://invalid.example'),
    ]) {
      const rejected = bad();
      await new Promise((resolve) => rejected.once('connect_error', resolve));
      rejected.close();
    }
    const socket = connect(f.url, a.cookie);
    await new Promise<void>((resolve) => socket.once('connect', resolve));
    socket.emit('join', userRoom(b.id));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect([...f.io.sockets.sockets.get(socket.id!)!.rooms].sort()).toEqual(
      [socket.id, userRoom(a.id)].sort(),
    );
    const start = Date.now();
    const disconnected = new Promise((resolve) => socket.once('disconnect', resolve));
    expect((await a.request('auth/logout', 'POST', {})).ok).toBe(true);
    await disconnected;
    expect(Date.now() - start).toBeLessThan(5000);
  } finally {
    await f.close();
  }
}, 15000);

import { createHash, randomBytes, randomUUIDv7 } from 'node:crypto';
import { matchFixture } from './game-fixture';
import { chatTyping, events, type DurableEvent } from '../../packages/event-contracts/src';
import { publishStream, startStream } from '../../apps/worker/src/stream';
it('retires notifications addressed to a deleted account before publishing later alerts', async () => {
  const f = await fixture();
  const missing = randomUUIDv7();
  const active = await f.account();
  try {
    const expired = await f.db.outboxEvent.create({
      data: {
        aggregateId: missing,
        correlationId: randomUUIDv7(),
        eventType: events.notificationCreated,
        schemaVersion: 1,
        payload: { id: randomUUIDv7() },
      },
    });
    await f.db.outboxEvent.create({
      data: {
        aggregateId: active.id,
        correlationId: randomUUIDv7(),
        eventType: events.newLogin,
        schemaVersion: 1,
        payload: {},
      },
    });
    const seen: string[] = [];
    const send = async (event: DurableEvent) => {
      seen.push(event.aggregateId);
    };
    await publishStream(f.db, send, missing);
    expect(seen).toEqual([]);
    expect(
      (await f.db.outboxEvent.findUniqueOrThrow({ where: { id: expired.id } })).publishedAt,
    ).toBeInstanceOf(Date);
    await publishStream(f.db, send, active.id);
    expect(seen).toEqual([active.id]);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: [missing, active.id] } } });
    await f.close();
  }
}, 20000);

it('sends expiring typing hints only to active, unblocked conversation peers', async () => {
  const f = await gatewayFixture();
  const users = await Promise.all([f.account(), f.account(), f.account(), f.account()]);
  const [sender, , blocked, removed] = users as [
    (typeof users)[number],
    (typeof users)[number],
    (typeof users)[number],
    (typeof users)[number],
  ];
  const conversation = await f.db.conversation.create({
    data: {
      kind: 'GROUP',
      creatorId: sender.id,
      name: 'Synthetic typing',
      creationKey: randomUUIDv7(),
      members: {
        create: users.map((user) => ({
          userId: user.id,
          removedAt: user.id === removed.id ? new Date() : null,
        })),
      },
    },
  });
  await f.db.userBlock.create({ data: { ownerId: blocked.id, targetId: sender.id } });
  const sockets = users.map((user) => connect(f.url, user.cookie));
  const seen: unknown[][] = [[], [], [], []];
  try {
    await Promise.all(
      sockets.map((socket, index) => {
        socket.on(events.chatTyping, (event) => seen[index]!.push(event));
        return new Promise<void>((resolve) => socket.once('connect', resolve));
      }),
    );
    sockets[3]!.emit(events.chatTyping, { conversationId: conversation.id });
    sockets[0]!.emit(events.chatTyping, { conversationId: conversation.id, text: 'invalid field' });
    sockets[0]!.emit(events.chatTyping, { conversationId: conversation.id });
    await expect.poll(() => seen.map((items) => items.length)).toEqual([0, 1, 0, 0]);
    const event = chatTyping.parse(seen[1]![0]);
    expect(event.aggregateId).toBe(conversation.id);
    expect(event.payload.userId).toBe(sender.id);
    expect(+new Date(event.payload.expiresAt) - +new Date(event.occurredAt)).toBe(4500);
  } finally {
    sockets.forEach((socket) => socket.close());
    await f.db.conversation.delete({ where: { id: conversation.id } });
    await f.close();
  }
}, 20000);

it('commits once on redelivery and syncs only missed events after a network drop', async () => {
  const f = await gatewayFixture();
  const a = await f.account(),
    b = await f.account();
  const emit = () =>
    f.db.outboxEvent.create({
      data: {
        aggregateId: a.id,
        correlationId: randomUUIDv7(),
        eventType: events.newLogin,
        schemaVersion: 1,
        payload: {},
      },
    });
  const socket = connect(f.url, a.cookie);
  const received: number[] = [];
  socket.on(events.newLogin, (e: DurableEvent) => received.push(e.sequence));
  let worker: ReturnType<typeof startStream> | undefined;
  try {
    await new Promise<void>((resolve) => socket.once('connect', resolve));
    await emit();
    worker = startStream(f.db, process.env.REDIS_URL!, a.id);
    await expect.poll(() => received).toEqual([1]);
    socket.io.engine.close();
    await worker.close();
    await Promise.all([emit(), emit()]);
    await expect(
      publishStream(
        f.db,
        async () => {
          throw Error('lost ack');
        },
        a.id,
      ),
    ).rejects.toThrow('lost ack');
    await Promise.all([1, 2].map(() => publishStream(f.db, async () => {}, a.id)));
    socket.connect();
    await new Promise<void>((resolve) => socket.once('connect', resolve));
    const path = 'realtime/sync?since=1';
    const page = (await (await a.request(path)).json()).data;
    expect(page.events.map((e: DurableEvent) => e.sequence)).toEqual([2, 3]);
    expect((await (await b.request(path)).json()).data.events).toEqual([]);
    expect((await a.request(path + '&userId=' + b.id)).status).toBe(400);
    expect((await a.request('realtime/sync?since=-1')).status).toBe(400);
    await emit();
    worker = startStream(f.db, process.env.REDIS_URL!, a.id);
    await expect.poll(() => received).toEqual([1, 4]);
    expect((await (await a.request('realtime/sync?since=4')).json()).data.events).toEqual([]);
  } finally {
    socket.close();
    await worker?.close();
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: a.id } });
    await f.close();
  }
}, 25000);

it('shares public presence once across tabs and filters private fields and both block directions', async () => {
  const f = await gatewayFixture();
  const [a, b, c, d] = await Promise.all([f.account(), f.account(), f.account(), f.account()]);
  const watchers = [b, c, d].map((w) => connect(f.url, w.cookie));
  const seen: boolean[][] = [[], [], []];
  const open = async () => {
    const s = connect(f.url, a.cookie);
    await new Promise<void>((r) => s.once('connect', r));
    return s;
  };
  const pause = () => new Promise((r) => setTimeout(r, 200));
  try {
    await Promise.all(
      watchers.map((s, i) => {
        s.on(events.presenceChanged, (e) => {
          if (e.aggregateId === a.id) seen[i]!.push(e.payload.online);
        });
        return new Promise<void>((r) => s.once('connect', r));
      }),
    );
    const hidden = await open();
    await pause();
    hidden.close();
    await pause();
    expect(seen).toEqual([[], [], []]);
    expect(
      (
        await a.request('profiles/me', 'PATCH', {
          audience: 'PUBLIC',
          fields: { online: 'PUBLIC' },
        })
      ).ok,
    ).toBe(true);
    await f.db.userBlock.createMany({
      data: [
        { ownerId: a.id, targetId: c.id },
        { ownerId: d.id, targetId: a.id },
      ],
    });
    const first = await open(),
      second = await open();
    await expect.poll(() => seen).toEqual([[true], [], []]);
    first.close();
    await pause();
    expect(seen).toEqual([[true], [], []]);
    second.close();
    await expect.poll(() => seen).toEqual([[true, false], [], []]);
  } finally {
    watchers.forEach((s) => s.close());
    await f.close();
  }
}, 25000);

function connected(socket: ReturnType<typeof connect>) {
  return new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
}

async function expectDenied(url: string, cookie: string) {
  const socket = connect(url, cookie);
  try {
    await expect(connected(socket)).rejects.toThrow('DENIED');
  } finally {
    socket.close();
  }
}

it('disconnects restricted, expired and rebound sessions while leaving other users online', async () => {
  const f = await gatewayFixture();
  const sockets: ReturnType<typeof connect>[] = [];
  try {
    const [restricted, expired, rebound, valid] = await Promise.all([
      f.account(), f.account(), f.account(), f.account(),
    ]);
    for (const account of [restricted, expired, rebound, valid]) sockets.push(connect(f.url, account.cookie));
    await Promise.all(sockets.map(connected));
    const removed = sockets.slice(0, 3).map(s => new Promise<void>(resolve => {
      s.once('disconnect', () => resolve());
    }));
    await f.db.$transaction([
      f.db.user.update({ where: { id: restricted.id },
        data: { state: 'RESTRICTED', restrictedFeatures: ['realtime'] } }),
      f.db.session.updateMany({ where: { userId: expired.id }, data: {
        createdAt: new Date(Date.now() - 60000), expiresAt: new Date(Date.now() - 1000),
      } }),
      f.db.session.updateMany({ where: { userId: rebound.id }, data: { userId: valid.id } }),
    ]);
    const start = Date.now();
    await Promise.all(removed);
    expect(Date.now() - start).toBeLessThan(5000);
    expect(sockets[3]!.connected).toBe(true);
    await expectDenied(f.url, restricted.cookie);
    await expectDenied(f.url, expired.cookie);
  } finally {
    sockets.forEach(s => s.close());
    await f.close();
  }
}, 15000);

it('requires a current guest seat at admission and revalidation', async () => {
  const f = await gatewayFixture();
  const match = await matchFixture();
  const token = randomBytes(32).toString('base64url');
  const session = await f.db.session.create({ data: {
    tokenHash: createHash('sha256').update(token).digest('hex'), deviceHash: randomUUIDv7(),
    expiresAt: new Date(Date.now() + 60000),
  } });
  const cookie = 'lamma=' + token;
  let socket: ReturnType<typeof connect> | undefined;
  try {
    await f.db.gameGuest.create({ data: { id: session.id } });
    const seat = await f.db.gameRoomMember.create({
      data: { guestId: session.id, roomId: match.room.id },
    });
    socket = connect(f.url, cookie);
    await connected(socket);
    expect([...f.io.sockets.sockets.get(socket.id!)!.rooms]).toEqual([socket.id]);
    const closed = new Promise<void>(resolve => socket!.once('disconnect', () => resolve()));
    await f.db.gameRoomMember.update({ where: { id: seat.id }, data: { leftAt: new Date() } });
    const start = Date.now();
    await closed;
    expect(Date.now() - start).toBeLessThan(5000);
    await expectDenied(f.url, cookie);
  } finally {
    socket?.close();
    await match.close();
    await f.db.gameGuest.deleteMany({ where: { id: session.id } });
    await f.db.session.deleteMany({ where: { id: session.id } });
    await f.close();
  }
}, 15000);

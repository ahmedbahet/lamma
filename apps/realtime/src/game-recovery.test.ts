import { once } from 'node:events';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { gameDelivery } from '@lamma/validation';
import { randomUUIDv7 } from 'node:crypto';
import { channel } from 'node:diagnostics_channel';
import { setImmediate } from 'node:timers/promises';
import { expect, it, vi } from 'vitest';
import { gameEvents } from '@lamma/event-contracts';
import { games } from './games';

vi.mock('@lamma/api/rooms', () => ({ roomAction: vi.fn() }));
vi.mock('@lamma/game-runtime/runtime', () => ({
  seat: vi.fn(),
  playerSnapshot: async () => ({
    scope: 'match', stateVersion: 3, round: 1, phase: 'ROUND_ACTIVE', deadline: null, view: {},
  }),
}));

it('counts only acknowledged recovery snapshots, excluding routine syncs and late or invalid ACKs', async () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const emit = vi.fn<(name: string, event: unknown, ack?: (...args: unknown[]) => void) => boolean>()
    .mockReturnValue(true);
  const socket = {
    connected: true,
    data: { userId: randomUUIDv7(), sessionId: randomUUIDv7() },
    on: (type: string, receive: (event: unknown) => void) => handlers.set(type, receive),
    timeout: vi.fn().mockReturnThis(),
    emit,
  };
  const server = { on: (_name: string, join: (client: typeof socket) => void) => join(socket) };
  const db = { $transaction: async (run: () => Promise<unknown>) => run() };
  const redis = { duplicate: () => ({ on: vi.fn(), subscribe: vi.fn(), disconnect: vi.fn() }),
    incr: async () => 2 };
  const runtime = games(server as never, db as never, redis as never);
  const metrics = channel('lamma.business');
  const values: unknown[] = [];
  const capture = (event: unknown) => { values.push(event); };
  metrics.subscribe(capture);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
  const request = async (recovering: boolean) => {
    const eventId = randomUUIDv7();
    handlers.get(gameEvents.reconnect)!({
      eventId, eventType: gameEvents.reconnect, schemaVersion: 1,
      aggregateId: randomUUIDv7(), correlationId: randomUUIDv7(), occurredAt: new Date().toISOString(),
      payload: { stateVersion: 0, ...(recovering && { recovering: true }) },
    });
    await setImmediate();
    const delivery = emit.mock.calls.at(-1)!;
    expect(delivery[1]).toMatchObject({ correlationId: eventId });
    return delivery[2];
  };
  try {
    expect(await request(false)).toBeUndefined();
    expect(socket.timeout).not.toHaveBeenCalled();
    const confirm = await request(true);
    expect(socket.timeout).toHaveBeenCalledWith(5000);
    expect(values).toEqual(['reconnect_sent', 'reconnect_sent']);
    confirm!(null);
    (await request(true))!(new Error('timeout'));
    (await request(true))!(null, 'private-marker');
    const late = await request(true);
    clock.mockReturnValue(1700000005000);
    late!(null);
    expect(values.filter(event => event !== 'reconnect_sent')).toEqual([
      'reconnect_confirmed', 'reconnect_unconfirmed', 'reconnect_unconfirmed', 'reconnect_unconfirmed',
    ]);
  } finally {
    clock.mockRestore();
    metrics.unsubscribe(capture);
    runtime.close();
  }
});

it('accepts an empty ACK over a loopback socket for the matching recovery request', async () => {
  const http = createServer();
  const io = new Server(http, { transports: ['websocket'] });
  const sessionId = randomUUIDv7();
  io.use((socket, next) => {
    socket.data = { sessionId, userId: randomUUIDv7() };
    next();
  });
  const db = { $transaction: async (run: () => Promise<unknown>) => run() };
  const redis = { duplicate: () => ({ on: vi.fn(), subscribe: vi.fn(), disconnect: vi.fn() }),
    incr: async () => 2 };
  const runtime = games(io, db as never, redis as never);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const address = http.address();
  if (!address || typeof address === 'string') throw Error('Expected loopback');
  const socket = connect('http://127.0.0.1:' + address.port, {
    transports: ['websocket'], reconnection: false, autoConnect: false,
  });
  const events: unknown[] = [];
  const capture = (value: unknown) => { events.push(value); };
  const metrics = channel('lamma.business');
  metrics.subscribe(capture);
  try {
    const eventId = randomUUIDv7(), aggregateId = randomUUIDv7();
    socket.onAny((name, raw, confirm) => {
      const parsed = gameDelivery.safeParse(raw);
      if (name === gameEvents.updated && parsed.success && parsed.data.aggregateId === aggregateId &&
          parsed.data.correlationId === eventId && typeof confirm === 'function') confirm();
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
      socket.connect();
    });
    socket.emit(gameEvents.reconnect, {
      eventId, aggregateId, eventType: gameEvents.reconnect, schemaVersion: 1,
      correlationId: randomUUIDv7(), occurredAt: new Date().toISOString(),
      payload: { stateVersion: 0, recovering: true },
    });
    await vi.waitFor(() => expect(events).toEqual(['reconnect_sent', 'reconnect_confirmed']));
  } finally {
    metrics.unsubscribe(capture);
    socket.disconnect();
    runtime.close();
    await io.close();
  }
});

const { playerSnapshot } = await vi.importActual<typeof import('@lamma/game-runtime/runtime')>(
  '@lamma/game-runtime/runtime',
);

it('denies recovery before loading game state for invalid sessions, nonmembers and blocks', async () => {
  const sessionId = randomUUIDv7(), userId = randomUUIDv7(), roomId = randomUUIDv7();
  const user = { id: userId, state: 'ACTIVE', restrictedFeatures: [] };
  const findFirst = vi.fn().mockResolvedValue(null);
  const roster = vi.fn().mockResolvedValue([]);
  const tx = {
    gameMatch: { findUniqueOrThrow: async () => ({ roomId }) },
    session: { findFirst },
    gameRoomMember: { findMany: roster },
    userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  const recover = () => playerSnapshot(tx as never, randomUUIDv7(), sessionId);
  await expect(recover()).rejects.toThrow('DENIED');
  expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: sessionId, revokedAt: null, expiresAt: { gt: expect.any(Date) } },
  }));
  expect(roster).not.toHaveBeenCalled();
  findFirst.mockResolvedValue({ user });
  await expect(recover()).rejects.toThrow('DENIED');
  roster.mockResolvedValue([{ userId }]);
  tx.userBlock.findFirst.mockResolvedValue({ id: randomUUIDv7() });
  await expect(recover()).rejects.toThrow('DENIED');
  tx.userBlock.findFirst.mockResolvedValue(null);
  findFirst.mockResolvedValue({ user: { ...user, state: 'RESTRICTED', restrictedFeatures: ['realtime'] } });
  await expect(recover()).rejects.toThrow('DENIED');
});

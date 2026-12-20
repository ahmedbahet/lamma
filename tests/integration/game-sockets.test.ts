import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fixture } from './profile-fixture';
import { catalog } from './game-fixture';
import { register } from '../../packages/game-modules/registry';
import { Runtime, commands } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
import { gameStream } from '../../apps/worker/src/game-stream';
import { gameEvents as e, type EventEnvelope } from '../../packages/event-contracts/src';
import { attach } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';
it('publishes lobby changes, authorizes socket actions and personalizes reconnect snapshots', async () => {
  const f = await fixture(),
    db = f.db,
    c = await catalog(db),
    slug = c.definition.slug;
  register({
    id: slug,
    version: '1',
    createInitialState: () => ({ secret: 'hidden' }),
    validateAction: (_, __, a) =>
      a === 'play' ? { valid: true } : { valid: false, reason: 'INVALID' },
    applyAction: (s) => s,
    onDeadline: (s) => s,
    getPlayerView: (_, id) => ({ me: id }),
    getResult: () => null,
  });
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw Error();
  const url = 'http://127.0.0.1:' + addr.port,
    redisUrl = process.env.REDIS_URL!,
    gateway = attach(server, db, redisUrl),
    cache = new Redis(redisUrl);
  let now = Date.now();
  const runtime = new Runtime(db, cache, () => now, 60_000),
    inbox = commands(runtime);
  await inbox.ready;
  const [a, b, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
  const create = await a.request('rooms', 'POST', {
    requestId: randomUUIDv7(),
    slug,
    version: '1',
    kind: 'PUBLIC_CASUAL',
    settings: {
      limit: 2,
      rounds: 1,
      timerMs: 60000,
      categories: [],
      difficulty: 'easy',
      chat: false,
      spectators: false,
    },
  });
  const room = (await create.json()).data,
    roomId = room.roomId,
    path = 'rooms/' + roomId;
  const stream = gameStream(db, redisUrl, roomId);
  const [sa, sb, sx] = [
    connect(url, a.cookie),
    connect(url, b.cookie),
    connect(url, outsider.cookie),
  ] as const;
  const messages: EventEnvelope[][] = [[], [], []];
  const sockets = [sa, sb, sx];
  sockets.forEach((s, i) =>
    s.onAny((type, msg) => {
      if (type.startsWith('game.')) messages[i]!.push(msg);
    }),
  );
  const send = (type: string, aggregateId: string, payload: unknown) => ({
    eventId: randomUUIDv7(),
    aggregateId,
    eventType: type,
    correlationId: randomUUIDv7(),
    schemaVersion: 1,
    occurredAt: new Date().toISOString(),
    payload,
  });
  let updates: ReturnType<typeof gameStream> | undefined;
  const socketWait = { timeout: 15_000 };
  try {
    await Promise.all(
      sockets.map((s) => new Promise<void>((r) => (s.connected ? r() : s.once('connect', r)))),
    );
    const peer = (await (await b.request(path, 'POST', { op: 'join' })).json()).data;
    await expect.poll(() => messages[0]!.some((m) => m.eventType === e.joined), socketWait).toBe(true);
    for (const s of [sa, sb]) s.emit(e.ready, send(e.ready, roomId, { ready: true }));
    await expect.poll(() => db.gameRoomMember.count({ where: { roomId, ready: true } }), socketWait).toBe(2);
    const id = (await (await a.request(path, 'POST', { op: 'start' })).json()).data.matchId;
    updates = gameStream(db, redisUrl, id);
    await runtime.acquire(id);
    now += 3000;
    await runtime.advance(id);
    await expect.poll(() => messages[0]!.some((m) => m.eventType === e.started), socketWait).toBe(true);
    const action = send(e.submit, id, { action: 'play', stateVersion: 1 });
    sx.emit(e.submit, action);
    sa.emit(e.submit, { ...action, payload: { ...(action.payload as object), score: 100 } });
    await new Promise((r) => setTimeout(r, 150));
    expect((await db.gameMatch.findUniqueOrThrow({ where: { id } })).stateVersion).toBe(1);
    sa.emit(e.submit, action);
    await expect.poll(() => messages[0]!.some((m) => m.eventType === e.accepted), socketWait).toBe(true);
    sa.emit(e.submit, action);
    const reconnect = send(e.reconnect, id, { stateVersion: 0 });
    for (const s of sockets) s.emit(e.reconnect, reconnect);
    for (const [i, me] of [room.memberId, peer.memberId].entries()) {
      await expect
        .poll(() => messages[i]!.find((m) => m.correlationId === reconnect.eventId)?.payload, socketWait)
        .toMatchObject({ stateVersion: 2, view: { me } });
    }
    expect(messages[2]).toHaveLength(0);
    expect(JSON.stringify(messages)).not.toContain('hidden');
    expect(await db.gameAction.count({ where: { id: action.eventId } })).toBe(1);
    const reportId = randomUUIDv7();
    const reportRound = await db.gameRound.findUniqueOrThrow({
      where: { matchId_number: { matchId: id, number: 1 } },
    });
    await db.visibleGameReport.create({ data: {
      id: reportId, roundId: reportRound.id, reporterId: a.id,
      targetKind: 'clue', targetKey: '2', reason: 'harassment',
    } });
    async function reportStatus(socket: typeof sa, index: number, status: string) {
      const request = send(e.reportStatusRequest, id, { reportId, round: 1 });
      socket.emit(e.reportStatusRequest, request);
      await expect.poll(() => messages[index]!.find((m) => m.correlationId === request.eventId)?.payload, socketWait)
        .toEqual({ reportId, status });
    }
    await reportStatus(sa, 0, 'pending');
    now += 60000;
    await runtime.advance(id);
    await reportStatus(sa, 0, 'recorded');
    await reportStatus(sb, 1, 'not_recorded');
    expect(messages[2]).toHaveLength(0);
  } finally {
    sockets.forEach((s) => s.close());
    await stream.close();
    await updates?.close();
    await gateway.close();
    inbox.close();
    await runtime.close();
    cache.disconnect();
    await c.close();
    await f.close();
  }
}, 90000);

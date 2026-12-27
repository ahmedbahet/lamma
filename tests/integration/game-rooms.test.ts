import { channel } from 'node:diagnostics_channel';
import { gameEvents } from '../../packages/event-contracts/src';
import { seat } from '../../apps/game-runtime/src/runtime';
import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { catalog, matchFixture } from './game-fixture';
import { register } from '../../packages/game-modules/registry';
import { disconnected, roomAction } from '../../apps/api/src/games/games.repository';
it('authorizes private invites, serializes capacity and start, and transfers only host powers', async () => {
  const f = await fixture(),
    c = await catalog(f.db);
  const slug = c.definition.slug;
  register({
    id: slug,
    version: '1',
    createInitialState: () => 0,
    validateAction: () => ({ valid: false, reason: 'INVALID' }),
    applyAction: (s) => s,
    onDeadline: (s) => s,
    getPlayerView: (s) => s,
    getResult: () => null,
  });
  try {
    const [a, b, d] = await Promise.all([f.account(), f.account(), f.account()]);
    const input = {
      slug,
      version: '1',
      requestId: randomUUIDv7(),
      kind: 'PRIVATE_CASUAL',
      settings: {
        limit: 2,
        rounds: 1,
        timerMs: 6000,
        categories: [],
        difficulty: 'easy',
        chat: false,
        spectators: false,
      },
    };
    const create = async (body: unknown) =>
      (await (await a.request('rooms', 'POST', body)).json()).data;
    const room = await create(input);
    expect((await create(input)).roomId).toBe(room.roomId);
    const path = 'rooms/' + room.roomId;
    const send = (user: typeof a, op: string, data = {}) =>
      user.request(path, 'POST', { op, ...data });
    expect((await b.request(path)).status).toBe(404);
    expect((await send(a, 'revoke')).status).toBe(200);
    expect((await send(b, 'join', { code: room.code })).status).toBe(404);
    const { code } = (await (await send(a, 'invite')).json()).data;
    await f.db.userBlock.create({ data: { ownerId: d.id, targetId: a.id } });
    expect((await send(d, 'join', { code })).status).toBe(404);
    await f.db.userBlock.delete({ where: { ownerId_targetId: { ownerId: d.id, targetId: a.id } } });
    await f.db.userBlock.create({ data: { ownerId: a.id, targetId: d.id } });
    expect((await send(d, 'join', { code })).status).toBe(404);
    await f.db.userBlock.delete({ where: { ownerId_targetId: { ownerId: a.id, targetId: d.id } } });
    const joins = await Promise.all([b, d].map((u) => send(u, 'join', { code })));
    expect(joins.map((r) => r.status).sort()).toEqual([200, 409]);
    const peer = joins[0]!.ok ? b : d;
    expect((await send(peer, 'start')).status).toBe(404);
    expect((await send(a, 'start')).status).toBe(409);
    await disconnected(f.db, a.id);
    expect((await send(a, 'invite')).status).toBe(404);
    const updated = { aggregateId: room.roomId, eventType: gameEvents.updated };
    const before = await f.db.outboxEvent.count({ where: updated });
    const responses = await Promise.all([a, peer].map((u) => send(u, 'ready', { ready: true })));
    const counts = [];
    for (const response of responses) {
      expect(response.status).toBe(200);
      const { data } = await response.json();
      expect(data.members).toContainEqual(expect.objectContaining({ id: data.memberId, ready: true }));
      counts.push(data.members.filter((m: { ready: boolean }) => m.ready).length);
    }
    expect(counts.sort()).toEqual([1, 2]);
    expect(await f.db.outboxEvent.count({ where: updated })).toBe(before + 2);
    expect(
      (await Promise.all([1, 2].map(() => send(peer, 'start')))).filter((r) => r.ok),
    ).toHaveLength(1);
    const pub = await create({ ...input, requestId: randomUUIDv7(), kind: 'PUBLIC_CASUAL' });
    const p = 'rooms/' + pub.roomId;
    const joined = (await (await b.request(p, 'POST', { op: 'join' })).json()).data;
    expect((await a.request(p, 'POST', { op: 'kick', memberId: joined.memberId })).ok).toBe(true);
    expect((await b.request(p, 'POST', { op: 'join' })).ok).toBe(false);
    await f.db.userBlock.create({ data: { ownerId: d.id, targetId: a.id } });
    expect((await d.request(p, 'POST', { op: 'join' })).status).toBe(404);
    expect((await a.request(p, 'POST', { op: 'leave' })).ok).toBe(true);
  } finally {
    await c.close();
    await f.close();
  }
}, 30000);

it('does not start a question match without enough eligible content', async () => {
  const f = await fixture();
  let roomId = '';
  try {
    const [host, peer] = await Promise.all([f.account(), f.account()]);
    const response = await host.request('rooms', 'POST', {
      slug: 'egyptian-movies',
      version: '1',
      requestId: randomUUIDv7(),
      kind: 'PRIVATE_CASUAL',
      settings: {
        limit: 2,
        rounds: 2,
        timerMs: 15000,
        categories: ['missing'],
        difficulty: 'easy',
        chat: false,
        spectators: false,
      },
    });
    expect(response.status).toBe(200);
    const room = (await response.json()).data;
    roomId = room.roomId;
    const path = 'rooms/' + roomId;
    expect((await peer.request(path, 'POST', { op: 'join', code: room.code })).ok).toBe(true);
    await Promise.all(
      [host, peer].map((u) => u.request(path, 'POST', { op: 'ready', ready: true })),
    );
    expect((await host.request(path, 'POST', { op: 'start' })).status).toBe(409);
    expect(await f.db.gameMatch.count({ where: { roomId } })).toBe(0);
  } finally {
    if (roomId) {
      const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await f.db.gameRoom.delete({ where: { id: roomId } });
      await f.db.gameConfig.delete({ where: { id: room.configId } });
    }
    await f.close();
  }
}, 30000);

it('allows concurrent room views while excluding writers and rechecking blocks', async () => {
  const f = await matchFixture();
  const roomId = f.room.id;
  const userId = f.users[0]!.id;
  const peerId = f.users[1]!.id;
  try {
    const settings = {
      limit: 2, rounds: 1, timerMs: 6000, categories: [], difficulty: 'easy',
      chat: false, spectators: false,
    };
    await f.db.gameConfig.update({ where: { id: f.room.configId }, data: { settings } });
    await f.db.$transaction(async (tx) => {
      const view = await roomAction(tx, userId, roomId, { op: 'view' });
      expect(view).toMatchObject({
        slug: f.definition.slug, version: f.version.version, settings, matchId: f.match.id,
        memberId: f.players.find(p => p.userId === userId)!.id,
      });
      // Use a second connection so the first viewer's row lock is still held.
      expect(await f.db.$queryRaw`SELECT id FROM game_rooms WHERE id = ${roomId}::uuid FOR SHARE NOWAIT`)
        .toEqual([{ id: roomId }]);
      expect(await f.db.$queryRaw`SELECT id FROM game_rooms WHERE id = ${roomId}::uuid FOR UPDATE SKIP LOCKED`)
        .toEqual([]);
    });
    expect(await f.db.$queryRaw`SELECT id FROM game_rooms WHERE id = ${roomId}::uuid FOR UPDATE NOWAIT`)
      .toEqual([{ id: roomId }]);
    await f.db.userBlock.create({ data: { ownerId: peerId, targetId: userId } });
    for (const actor of [userId, peerId]) {
      await expect(f.db.$transaction(tx => roomAction(tx, actor, roomId, { op: 'view' })))
        .rejects.toThrow('NOT_FOUND');
    }
  } finally {
    await f.db.userBlock.deleteMany({ where: { ownerId: peerId, targetId: userId } });
    await f.close();
  }
});

it('checks socket ownership, expiry, permissions and blocks in one locked room view', async () => {
  const metrics = channel('lamma.business');
  let queries = 0;
  const count = (value: unknown) => { if (value === 'db_query') queries++; };
  metrics.subscribe(count);
  const f = await matchFixture();
  const roomId = f.room.id, userId = f.users[0]!.id, peerId = f.users[1]!.id;
  const where = { id: randomUUIDv7() };
  const actor = { userId, sessionId: where.id };
  const view = () => f.db.$transaction(tx => roomAction(tx, actor, roomId, { op: 'view' }));
  const block = { ownerId: peerId, targetId: userId };
  try {
    await f.db.gameConfig.update({ where: { id: f.room.configId }, data: { settings: {
      limit: 2, rounds: 1, timerMs: 6000, categories: [], difficulty: 'easy',
      chat: false, spectators: false,
    } } });
    await f.db.session.create({ data: {
      ...where, userId, tokenHash: randomUUIDv7(), deviceHash: randomUUIDv7(),
      expiresAt: new Date(Date.now() + 60000),
    } });
    // Compare equivalent snapshots on the same fixture, counting only Prisma query events.
    queries = 0;
    const baseline = await f.db.$transaction(async tx => {
      if (!(await seat(tx, roomId, where.id))) throw Error('Missing fixture seat');
      return roomAction(tx, userId, roomId, { op: 'view' });
    });
    const separate = queries;
    queries = 0;
    expect(await view()).toEqual(baseline);
    expect(queries).toBeGreaterThan(0);
    expect(queries).toBeLessThan(separate);
    await f.db.userBlock.create({ data: block });
    await expect(view()).rejects.toThrow('NOT_FOUND');
    await f.db.userBlock.deleteMany({ where: block });
    for (const feature of ['realtime', 'games', 'invites']) {
      await f.db.user.update({ where: { id: userId }, data: {
        state: 'RESTRICTED', restrictedFeatures: [feature],
      } });
      await expect(view()).rejects.toThrow('NOT_FOUND');
    }
    await f.db.user.update({ where: { id: userId }, data: { state: 'ACTIVE' } });
    for (const data of [
      { userId: peerId },
      { userId, createdAt: new Date(Date.now() - 60000), expiresAt: new Date(Date.now() - 1000) },
      { expiresAt: new Date(Date.now() + 60000), revokedAt: new Date() },
    ]) {
      await f.db.session.update({ where, data });
      await expect(view()).rejects.toThrow('NOT_FOUND');
    }
  } finally {
    metrics.unsubscribe(count);
    await f.db.userBlock.deleteMany({ where: block });
    await f.db.session.deleteMany({ where });
    await f.close();
  }
});

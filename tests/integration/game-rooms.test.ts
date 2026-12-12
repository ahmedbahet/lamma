import { it, expect } from 'vitest';
import { randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { catalog } from './game-fixture';
import { register } from '../../packages/game-modules/registry';
import { disconnected } from '../../apps/api/src/games/games.repository';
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
    await Promise.all([a, peer].map((u) => send(u, 'ready', { ready: true })));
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

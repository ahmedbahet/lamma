import { randomUUIDv7 } from 'node:crypto';
import { presenceConnection } from '../../apps/api/src/home/home.service';
import { expect, it } from 'vitest';
import { events, gameEvents } from '../../packages/event-contracts/src';
import { projectGameActivity } from '../../apps/worker/src/activity';
import { catalog } from './game-fixture';
import { fixture } from './profile-fixture';

it('only serves eligible public game activity and scopes presence, cursors and interactions', async () => {
  const f = await fixture();
  const viewer = await f.account();
  const friend = await f.account();
  const c = await catalog(f.db);
  const redis = presenceConnection(process.env.REDIS_URL!);
  const pair = [viewer.id, friend.id].sort();
  const now = Date.now();
  const makeRoom = async (kind: string) => {
    const config = await f.db.gameConfig.create({
      data: { versionId: c.version.id, settings: {} },
    });
    const room = await f.db.gameRoom.create({
      data: {
        creatorId: friend.id,
        configId: config.id,
        requestId: randomUUIDv7(),
        kind,
      },
    });
    await f.db.gameRoomMember.create({ data: { roomId: room.id, userId: friend.id, host: true } });
    return room;
  };
  const activity = async (query = '') =>
    (await (await viewer.request('home/activity' + query)).json()).data;
  const overview = async () => (await (await viewer.request('home')).json()).data;
  const project = (type: string, id: string, at: Date) =>
    f.db.$transaction((tx) => projectGameActivity(tx, type, id, at));
  try {
    await f.db.friendship.create({ data: { lowId: pair[0]!, highId: pair[1]! } });
    const first = await makeRoom('PUBLIC_CASUAL');
    const second = await makeRoom('PUBLIC_CASUAL');
    const secret = await makeRoom('PRIVATE_CASUAL');
    const finished = await makeRoom('PUBLIC_CASUAL');
    const privateMatch = await f.db.gameMatch.create({
      data: { roomId: secret.id, seed: 1, phase: 'RESULTS_PERSISTED' },
    });
    const publicMatch = await f.db.gameMatch.create({
      data: { roomId: finished.id, seed: 1, phase: 'RESULTS_PERSISTED' },
    });
    for (const match of [publicMatch, privateMatch]) {
      const member = await f.db.gameRoomMember.findUniqueOrThrow({
        where: { roomId_userId: { roomId: match.roomId, userId: friend.id } },
      });
      await f.db.gameResult.create({
        data: {
          matchId: match.id,
          idempotencyKey: match.id,
          result: { scores: { [member.id]: 1 } },
        },
      });
    }
    await project(events.publicGameRoomOpened, first.id, new Date(now - 1200));
    await project(events.publicGameRoomOpened, first.id, new Date(now));
    await project(events.publicGameRoomOpened, second.id, new Date(now - 600));
    await project(gameEvents.finished, publicMatch.id, new Date(now - 300));
    await project(gameEvents.finished, privateMatch.id, new Date(now));
    await project(events.publicGameRoomOpened, secret.id, new Date(now));
    expect(await f.db.activityEvent.count({ where: { actorId: friend.id } })).toBe(3);
    for (const kind of ['DATING_LIKE', 'CRUSH', 'PRIVATE_ROOM_PARTICIPATION']) {
      await expect(f.db.$executeRaw`
        INSERT INTO activity_events (id, kind, actor_id, room_id, occurred_at)
        VALUES (${randomUUIDv7()}::uuid, ${kind}::"ActivityKind", ${friend.id}::uuid, ${secret.id}::uuid, now())
      `).rejects.toThrow();
    }
    await f.db.activityEvent.create({
      data: {
        actorId: friend.id,
        roomId: secret.id,
        kind: 'PUBLIC_ROOM_OPENED',
        occurredAt: new Date(now),
      },
    });
    const page = await activity('?limit=1');
    expect(page.items[0]).toMatchObject({ roomId: null, kind: 'GAME_COMPLETED' });
    const next = await activity('?cursor=' + page.nextCursor + '&limit=2');
    expect(next.items.map(({ roomId }: { roomId: string }) => roomId)).toEqual([
      second.id,
      first.id,
    ]);
    expect(next.nextCursor).toBeNull();

    const visibleId = next.items[0].id;
    const action = (data: object) => viewer.request('home/activity/' + visibleId, 'POST', data);
    const comment = { op: 'comment', text: 'Synthetic comment', clientId: randomUUIDv7() };
    expect((await action(comment)).status).toBe(200);
    expect((await action(comment)).status).toBe(200);
    const comments = await (
      await viewer.request('home/activity/' + visibleId + '/comments')
    ).json();
    expect(comments.data).toHaveLength(1);
    expect((await action({ op: 'hide' })).status).toBe(200);
    expect((await viewer.request('home/activity/' + visibleId + '/comments')).status).toBe(404);
    expect((await activity()).items.map(({ roomId }: { roomId: string }) => roomId)).toEqual([
      null,
      first.id,
    ]);

    await redis.zadd('presence:expiry', Date.now() + 30000, friend.id);
    expect((await overview()).onlineFriends).toEqual([]);
    await f.db.userPrivacySettings.create({
      data: { userId: friend.id, audience: 'FRIENDS', fields: { online: 'FRIENDS' } },
    });
    expect((await overview()).onlineFriends[0].id).toBe(friend.id);
    await f.db.userBlock.create({ data: { ownerId: viewer.id, targetId: friend.id } });
    expect((await overview()).onlineFriends).toEqual([]);
    expect((await activity()).items).toEqual([]);
  } finally {
    await redis.zrem('presence:expiry', friend.id);
    redis.disconnect();
    await f.db.activityEvent.deleteMany({ where: { actorId: friend.id } });
    await c.close();
    await f.close();
  }
}, 30000);

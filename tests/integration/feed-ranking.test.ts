import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { catalog } from './game-fixture';
import { fixture } from './profile-fixture';

it('ranks visible shared interests before recency and persists chronological ordering', async () => {
  const f = await fixture();
  const viewer = await f.account();
  const older = await f.account();
  const newer = await f.account();
  const c = await catalog(f.db);
  const now = Date.now();
  const people = [older.id, newer.id];
  async function event(actorId: string, occurredAt: Date) {
    const [lowId, highId] = [viewer.id, actorId].sort();
    await f.db.friendship.create({ data: { lowId: lowId!, highId: highId! } });
    const config = await f.db.gameConfig.create({
      data: { versionId: c.version.id, settings: {} },
    });
    const room = await f.db.gameRoom.create({
      data: {
        configId: config.id,
        creatorId: actorId,
        requestId: randomUUIDv7(),
        kind: 'PUBLIC_CASUAL',
      },
    });
    return f.db.activityEvent.create({
      data: { actorId, roomId: room.id, kind: 'PUBLIC_ROOM_OPENED', occurredAt },
    });
  }
  const load = async (query = '') =>
    (await (await viewer.request('home/activity' + query)).json()).data;
  try {
    const first = await event(older.id, new Date(now - 60000));
    const second = await event(newer.id, new Date(now - 1000));
    for (const userId of [viewer.id, older.id])
      await f.db.userProfile.update({
        where: { userId },
        data: { interests: ['Synthetic signal'] },
      });
    await f.db.userPrivacySettings.create({
      data: { userId: older.id, fields: { interests: 'FRIENDS' } },
    });
    const ranked = await load('?limit=1');
    expect(ranked.items[0].id).toBe(first.id);
    const remainder = await load(
      '?' + new URLSearchParams({ cursor: ranked.nextCursor, snapshotAt: ranked.snapshotAt }),
    );
    expect(remainder.items.map(({ id }: { id: string }) => id)).toEqual([second.id]);

    await f.db.userPrivacySettings.update({
      where: { userId: older.id },
      data: { fields: { interests: 'PRIVATE' } },
    });
    expect((await load()).items[0].id).toBe(second.id);
    await f.db.userPrivacySettings.update({
      where: { userId: older.id },
      data: { fields: { interests: 'PUBLIC' } },
    });
    expect((await load()).items[0].id).toBe(first.id);

    const settings = await viewer.request('home/feed-settings', 'POST', { mode: 'chronological' });
    expect(settings.status).toBe(200);
    expect((await settings.json()).data).toMatchObject({
      mode: 'chronological',
      weights: { connections: 30, recency: 15 },
    });
    expect((await load()).items.map(({ id }: { id: string }) => id)).toEqual([second.id, first.id]);
    expect((await (await viewer.request('home/feed-settings')).json()).data.mode).toBe(
      'chronological',
    );
    await f.db.userPrivacySettings.update({
      where: { userId: older.id },
      data: { audience: 'PRIVATE' },
    });
    expect((await load()).items.map(({ id }: { id: string }) => id)).toEqual([second.id]);
  } finally {
    await f.db.activityEvent.deleteMany({ where: { actorId: { in: people } } });
    await c.close();
    await f.close();
  }
}, 30000);

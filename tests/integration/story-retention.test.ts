import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { storyRetention } from '../../apps/api/src/stories/story-retention';
import { expireStories, purgeStories } from '../../apps/media-worker/src/stories';
import { storage } from '../../packages/config/src/storage';
import { fixture } from './profile-fixture';

it('archives expired stories, revokes early deletions, and purges every stored rendition', async () => {
  const f = await fixture();
  const owner = await f.account();
  const viewer = await f.account();
  const published = new Date('2024-08-31T12:00:00.000Z');
  const asset = await f.db.mediaAsset.create({
    data: {
      ownerId: owner.id,
      key: randomUUID(),
      bytes: 12,
      state: 'READY',
      storyOnly: true,
      updatedAt: published,
    },
  });
  const now = new Date();
  const expired = await f.db.story.create({
    data: {
      ...storyRetention(new Date(now.getTime() - 2 * 86400000)),
      ownerId: owner.id,
      clientId: randomUUID(),
      audience: 'EVERYONE',
    },
  });
  const due = await f.db.story.create({
    data: {
      ...storyRetention(published),
      ownerId: owner.id,
      clientId: randomUUID(),
      audience: 'EVERYONE',
      media: { create: { assetId: asset.id } },
      views: { create: { userId: viewer.id } },
      reactions: { create: { userId: viewer.id, emoji: '🔥' } },
    },
  });
  const recentAsset = await f.db.mediaAsset.create({
    data: { ownerId: owner.id, key: randomUUID(), bytes: 12, state: 'READY', storyOnly: true },
  });
  const deletedEarly = await f.db.story.create({
    data: {
      ...storyRetention(new Date()),
      ownerId: owner.id,
      clientId: randomUUID(),
      audience: 'EVERYONE',
      media: { create: { assetId: recentAsset.id } },
    },
  });
  const recentQuarantine = 'quarantine/' + recentAsset.id;
  const store = storage();
  const prefix = 'media/' + asset.id + '/';
  const quarantine = 'quarantine/' + asset.id;
  const keys = [
    quarantine,
    ...['display.webp', 'thumbnail.webp', 'unrecognized.webp'].map((x) => prefix + x),
  ];
  try {
    for (const key of keys) await store.put(key, Buffer.from('RIFF1234WEBP'));
    expect((await store.list(prefix)).sort()).toEqual(keys.slice(1).sort());
    expect(await store.list(quarantine)).toContain(quarantine);
    const archive = async () => (await (await owner.request('stories/archive')).json()).data.items;
    expect((await archive()).map(({ id }: { id: string }) => id)).toEqual([expired.id]);
    expect((await (await viewer.request('stories/archive')).json()).data.items).toEqual([]);
    await expireStories(f.db, now);
    expect((await f.db.story.findUniqueOrThrow({ where: { id: expired.id } })).expiredAt).toEqual(
      now,
    );
    expect((await viewer.request('stories/' + expired.id + '/delete', 'POST', {})).status).toBe(
      200,
    );
    expect((await archive()).map(({ id }: { id: string }) => id)).toEqual([expired.id]);
    expect((await owner.request('stories/' + expired.id + '/delete', 'POST', {})).status).toBe(200);
    expect(await archive()).toEqual([]);
    const deadline = new Date('2025-02-28T12:00:00.000Z');
    expect(due.deleteAt).toEqual(deadline);
    await purgeStories(f.db, new Date(deadline.getTime() - 1));
    expect((await store.list(prefix)).sort()).toEqual(keys.slice(1).sort());
    expect(await store.list(quarantine)).toContain(quarantine);
    await purgeStories(f.db, deadline);
    expect(await store.list(prefix)).toEqual([]);
    expect(await store.list(quarantine)).toEqual([]);
    expect(await f.db.story.count({ where: { id: due.id } })).toBe(0);
    await purgeStories(f.db);
    expect(await store.list(prefix)).toEqual([]);
    expect(await store.list(quarantine)).toEqual([]);
    expect(await f.db.story.count({ where: { id: { in: [due.id, expired.id] } } })).toBe(0);
    expect(await f.db.mediaAsset.count({ where: { id: asset.id } })).toBe(0);
    expect(await f.db.storyView.count({ where: { storyId: due.id } })).toBe(0);
    expect(await f.db.storyReaction.count({ where: { storyId: due.id } })).toBe(0);
    const earlyPath = 'stories/' + deletedEarly.id;
    await store.put(recentQuarantine, Buffer.from('RIFF1234WEBP'));
    expect((await viewer.request(earlyPath)).status).toBe(200);
    expect((await owner.request(earlyPath + '/delete', 'POST', {})).status).toBe(200);
    expect((await viewer.request(earlyPath)).status).toBe(404);
    await purgeStories(f.db);
    expect(await store.list(recentQuarantine)).toEqual([recentQuarantine]);
    expect(await f.db.story.count({ where: { id: deletedEarly.id } })).toBe(1);
    await purgeStories(f.db, new Date(Date.now() + 302000));
    expect(await store.list(recentQuarantine)).toEqual([]);
    expect(await f.db.story.count({ where: { id: deletedEarly.id } })).toBe(0);
    await purgeStories(f.db);
  } finally {
    for (const key of keys) await store.remove(key);
    await store.remove(recentQuarantine);
    await f.db.story.deleteMany({ where: { id: { in: [due.id, expired.id, deletedEarly.id] } } });
    await f.close();
  }
}, 30000);

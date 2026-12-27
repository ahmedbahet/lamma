import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { storyRetention, storyDay } from '../../apps/api/src/stories/story-retention';
import { storage } from '../../packages/config/src/storage';
import { fixture } from './profile-fixture';

it.each(['CUSTOM', 'EVERYONE'] as const)(
  'revokes %s viewer access and signed requests one second after expiry without a job',
  checkExpiry,
  20000,
);

async function checkExpiry(audience: 'CUSTOM' | 'EVERYONE') {
  const f = await fixture();
  const owner = await f.account();
  const viewer = await f.account();
  const asset = await f.db.mediaAsset.create({
    data: { ownerId: owner.id, key: randomUUID(), bytes: 12, state: 'READY', storyOnly: true },
  });
  const keepUntil = storyRetention(new Date(Date.now() - storyDay + 60000));
  const story = await f.db.story.create({
    data: {
      ...keepUntil,
      ownerId: owner.id,
      clientId: randomUUID(),
      audience,
      recipients: audience === 'CUSTOM' ? { create: { userId: viewer.id } } : undefined,
      media: { create: { assetId: asset.id } },
    },
  });
  const key = 'media/' + asset.id + '/display.webp';
  const detail = 'stories/' + story.id;
  const link = 'media/links/' + asset.id + '?variant=display';
  try {
    await storage().put(key, Buffer.from('RIFF1234WEBP'));
    expect((await viewer.request(detail)).status).toBe(200);
    const { data } = await (await viewer.request(link)).json();
    expect(data.expires).toBe(keepUntil.expiresAt.getTime());
    expect((await viewer.request(data.url.slice(8))).status).toBe(200);
    await f.db.storyExclusion.create({ data: { storyId: story.id, userId: viewer.id } });
    expect((await viewer.request(detail)).status).toBe(404);
    expect((await viewer.request(data.url.slice(8))).status).toBe(404);
    await f.db.storyExclusion.deleteMany({ where: { storyId: story.id } });
    await f.db.story.update({
      where: { id: story.id },
      data: storyRetention(new Date(Date.now() - storyDay - 1000)),
    });
    expect((await viewer.request(detail)).status).toBe(404);
    expect((await viewer.request(link)).status).toBe(404);
    expect((await viewer.request(data.url.slice(8))).status).toBe(404);
    expect((await owner.request(detail)).status).toBe(200);
    expect((await f.db.story.findUniqueOrThrow({ where: { id: story.id } })).expiredAt).toBeNull();
  } finally {
    await storage().remove(key);
    await f.db.story.delete({ where: { id: story.id } });
    await f.close();
  }
}

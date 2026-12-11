import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { fixture } from './profile-fixture';
import { storage, fingerprint } from '../../packages/config/src/storage';
import { startMedia } from '../../apps/media-worker/src/queue';
import { cleanup, day } from '../../apps/media-worker/src/processor';
it('processes an upload on BullMQ and purges abandoned objects after 24 hours', async () => {
  const f = await fixture(),
    store = storage();
  const { id: ownerId } = await f.account();
  const bytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const create = (age: number) =>
    f.db.mediaAsset.create({
      data: {
        ownerId,
        key: randomUUID(),
        bytes: bytes.length,
        createdAt: new Date(Date.now() - age),
      },
    });
  const a = await create(0),
    old = await create(day + 1);
  const keys = [
    'quarantine/' + a.id,
    'quarantine/' + old.id,
    ...['profile', 'display', 'thumbnail'].map((n) => 'media/' + a.id + '/' + n + '.webp'),
  ];
  const runtime = startMedia(f.db, process.env.REDIS_QUEUE_URL!, 'media-test-' + a.id);
  try {
    await store.put('quarantine/' + a.id, bytes);
    await f.db.mediaAsset.update({
      where: { id: a.id },
      data: { state: 'UPLOADED', format: 'png', digest: fingerprint(bytes) },
    });
    const get = (id: string) => f.db.mediaAsset.findUniqueOrThrow({ where: { id } });
    await expect.poll(async () => (await get(a.id)).state, { timeout: 15000 }).toBe('READY');
    for (const key of keys.slice(2))
      expect((await store.get(key)).toString('ascii', 8, 12)).toBe('WEBP');
    await cleanup(f.db);
    expect((await get(old.id)).purgedAt).toBeTruthy();
  } finally {
    await runtime.close();
    for (const key of keys) await store.remove(key);
    await f.close();
  }
}, 30000);

import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { storage } from '../../packages/config/src/storage';
import { fixture } from './profile-fixture';
import { issue } from '../../apps/api/src/media/delivery.service';
it('checks signed media on every HTTP read including expiry and deletion', async () => {
  const f = await fixture(),
    a = await f.account(),
    b = await f.account();
  const { id } = await f.db.mediaAsset.create({
    data: { ownerId: a.id, key: randomUUID(), bytes: 12, state: 'READY' },
  });
  const key = 'media/' + id + '/display.webp';
  try {
    await storage().put(key, Buffer.from('RIFF1234WEBP'));
    const path = 'media/links/' + id + '?variant=display';
    const { url } = (await (await a.request(path)).json()).data;
    const content = url.slice(8);
    expect((await a.request(content)).headers.get('content-type')).toBe('image/webp');
    expect((await b.request(path)).status).toBe(404);
    expect((await b.request(content)).status).toBe(404);
    const old = issue(process.env.SESSION_SECRET!, a.id, id, 'display', Date.now() - 121000);
    expect((await a.request(old.url.slice(8))).status).toBe(404);
    await f.db.mediaAsset.update({ where: { id }, data: { state: 'DELETED' } });
    expect((await a.request(content)).status).toBe(404);
  } finally {
    await storage().remove(key);
    await f.close();
  }
}, 20000);

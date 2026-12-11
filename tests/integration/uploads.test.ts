import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { fixture } from './profile-fixture';
import { storage } from '../../packages/config/src/storage';
it('presigns a bounded object and checks owner, idempotency and actual bytes via HTTP', async () => {
  const f = await fixture();
  const keys: string[] = [];
  try {
    const a = await f.account(),
      b = await f.account();
    for (const data of [Buffer.from('fake'), Buffer.from('89504e470d0a1a0a', 'hex')]) {
      const input = { bytes: data.length, idempotencyKey: randomUUID() };
      const start = async () =>
        (await (await a.request('media/uploads', 'POST', input)).json()).data;
      const { id, url } = await start();
      keys.push('quarantine/' + id);
      expect((await start()).id).toBe(id);
      expect(new URL(url).searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
      const put = await fetch(url, {
        method: 'PUT',
        body: data,
        headers: { 'if-none-match': '*' },
      });
      expect(put.status).toBe(200);
      const path = 'media/uploads/' + id;
      expect((await b.request(path + '/complete', 'POST', {})).status).toBe(404);
      const r = await a.request(path + '/complete', 'POST', {});
      expect((await r.json()).data.state).toBe(data.length === 4 ? 'REJECTED' : 'UPLOADED');
      expect((await a.request(path)).status).toBe(200);
    }
  } finally {
    await Promise.all(keys.map((k) => storage().remove(k)));
    await f.close();
  }
}, 30000);

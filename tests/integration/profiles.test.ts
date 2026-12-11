import { it, expect } from 'vitest';
import { fixture } from './profile-fixture';
it('hides private data and makes either block direction indistinguishable from absence', async () => {
  const f = await fixture();
  try {
    const a = await f.account(),
      b = await f.account(),
      path = 'profiles/' + a.username;
    const patch = (body: unknown) => a.request('profiles/me', 'PATCH', body);
    expect((await patch({ level: 100 })).status).toBe(400);
    const own = await patch({ city: 'Cairo', bio: 'Hello', fields: { bio: 'PUBLIC' } });
    expect((await own.json()).data).toMatchObject({
      city: 'Cairo',
      bio: 'Hello',
      privateName: 'secret',
    });
    expect((await (await b.request(path)).json()).data).toEqual({
      self: false,
      username: a.username,
      displayName: 'اسم',
      bio: 'Hello',
    });
    const missing = await b.request('profiles/absent');
    expect(missing.status).toBe(404);
    const error = (await missing.json()).error;
    await patch({ audience: 'PRIVATE' });
    expect((await b.request(path)).status).toBe(404);
    await patch({ audience: 'PUBLIC' });
    await f.db.userBlock.create({ data: { ownerId: a.id, targetId: b.id } });
    for (const r of [await b.request(path), await a.request('profiles/' + b.username)]) {
      expect(r.status).toBe(404);
      expect((await r.json()).error).toEqual(error);
    }
  } finally {
    await f.close();
  }
}, 20000);

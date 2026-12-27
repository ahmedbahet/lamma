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

it('allows self edits but preserves another account’s profile across rejected writes', async () => {
  const f = await fixture();
  try {
    const owner = await f.account();
    const peer = await f.account();
    const write = { bio: 'Updated by peer' };
    expect((await peer.request('profiles/me', 'PATCH', write)).status).toBe(200);
    const readOwner = () => f.db.userProfile.findUniqueOrThrow({ where: { userId: owner.id } });
    const before = await readOwner();
    const [direct, override] = await Promise.all([
      peer.request('profiles/' + owner.username, 'PATCH', write),
      peer.request('profiles/me', 'PATCH', { ...write, userId: owner.id }),
    ]);
    expect(direct.status).toBe(404);
    expect(override.status).toBe(400);
    expect(await readOwner()).toEqual(before);
  } finally {
    await f.close();
  }
}, 20000);

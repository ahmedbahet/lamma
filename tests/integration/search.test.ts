import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
it('normalizes Arabic and English while hiding private and blocked profiles and communities', async () => {
  const f = await fixture();
  try {
    const [viewer, visible, hidden, blocked] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
      f.account(),
    ]);
    await visible.request('profiles/me', 'PATCH', { displayName: 'أَحمد Example' });
    await hidden.request('profiles/me', 'PATCH', {
      displayName: 'أحمد Hidden',
      audience: 'PRIVATE',
    });
    await blocked.request('profiles/me', 'PATCH', { displayName: 'أحمد Blocked' });
    await blocked.request(`friendships/blocks/${viewer.id}`, 'POST', {});
    const create = (actor: typeof viewer, visibility: 'PUBLIC' | 'PRIVATE') =>
      actor.request('communities', 'POST', {
        requestId: randomUUIDv7(),
        name: 'نادي أحمد',
        description: '',
        category: '',
        language: 'ar',
        rules: '',
        visibility,
        imageId: null,
        coverId: null,
      });
    const publicId = (await (await create(visible, 'PUBLIC')).json()).data.id;
    const privateId = (await (await create(hidden, 'PRIVATE')).json()).data.id;
    const hiddenCreatorId = (await (await create(hidden, 'PUBLIC')).json()).data.id;
    const blockedId = (await (await create(blocked, 'PUBLIC')).json()).data.id;
    const response = await viewer.request('search?q=' + encodeURIComponent('احمد'));
    expect(response.status).toBe(200);
    const result = (await response.json()).data;
    expect(result.users.items.map((x: { id: string }) => x.id)).toContain(visible.id);
    expect(result.users.items.map((x: { id: string }) => x.id)).not.toContain(hidden.id);
    expect(result.users.items.map((x: { id: string }) => x.id)).not.toContain(blocked.id);
    expect(result.communities.items.map((x: { id: string }) => x.id)).toContain(publicId);
    expect(result.communities.items.map((x: { id: string }) => x.id)).not.toContain(privateId);
    expect(result.communities.items.map((x: { id: string }) => x.id)).not.toContain(
      hiddenCreatorId,
    );
    expect(result.communities.items.map((x: { id: string }) => x.id)).not.toContain(blockedId);
    const english = await viewer.request('search?q=example&category=users');
    expect((await english.json()).data.users.items.map((x: { id: string }) => x.id)).toContain(
      visible.id,
    );
  } finally {
    await f.close();
  }
}, 30000);

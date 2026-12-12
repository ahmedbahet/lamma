import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
import { catalog } from './game-fixture';
it('normalizes Arabic and English while hiding private and blocked profiles and communities', async () => {
  const f = await fixture();
  const catalogFixture = await catalog(f.db, 'p10-room-' + randomUUIDv7());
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
    const room = async (owner: typeof viewer) => {
      const config = await f.db.gameConfig.create({
        data: { versionId: catalogFixture.version.id, settings: {} },
      });
      const created = await f.db.gameRoom.create({
        data: {
          configId: config.id,
          creatorId: owner.id,
          requestId: randomUUIDv7(),
          kind: 'PUBLIC_CASUAL',
        },
      });
      await f.db.gameRoomMember.create({
        data: { roomId: created.id, userId: owner.id, host: true },
      });
      return created.id;
    };
    const visibleRoom = await room(visible),
      blockedRoom = await room(blocked);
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
    const roomSearch = await viewer.request(
      'search?q=' + catalogFixture.definition.slug + '&category=rooms',
    );
    expect(roomSearch.status).toBe(200);
    const rooms = (await roomSearch.json()).data.rooms.items.map((v: { id: string }) => v.id);
    expect(rooms).toContain(visibleRoom);
    expect(rooms).not.toContain(blockedRoom);
  } finally {
    await catalogFixture.close();
    await f.close();
  }
}, 30000);

import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
it('enforces private membership, roles, post access, invitations and bans', async () => {
  const f = await fixture();
  try {
    const [owner, member, stranger, blocked] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
      f.account(),
    ]);
    const input = {
      requestId: randomUUIDv7(),
      name: 'Test',
      description: '',
      category: '',
      language: 'ar',
      rules: '',
      visibility: 'PRIVATE',
      imageId: null,
      coverId: null,
    };
    const created = await owner.request('communities', 'POST', input);
    expect(created.status).toBe(200);
    const community = (await created.json()).data;
    await owner.request('communities', 'POST', {
      ...input,
      requestId: randomUUIDv7(),
      name: 'Another',
    });
    const first = (await (await owner.request('communities?limit=1')).json()).data;
    const second = (
      await (await owner.request('communities?limit=1&cursor=' + first.nextCursor)).json()
    ).data;
    expect(first.items[0].id).not.toBe(second.items[0].id);
    expect((await (await owner.request('communities', 'POST', input)).json()).data.id).toBe(
      community.id,
    );
    const path = 'communities/' + community.id;
    expect((await stranger.request(path)).status).toBe(404);
    expect((await (await member.request(path, 'POST', { op: 'join' })).json()).data.status).toBe(
      'PENDING',
    );
    expect((await stranger.request(path + '/requests')).status).toBe(404);
    expect(
      (await owner.request(path, 'POST', { op: 'acceptRequest', userId: member.id })).status,
    ).toBe(200);
    expect((await member.request(path)).status).toBe(200);
    const post = await member.request(path + '/posts', 'POST', {
      requestId: randomUUIDv7(),
      kind: 'POLL',
      text: 'Question?',
      options: ['A', 'B'],
    });
    expect(post.status).toBe(200);
    const postId = (await post.json()).data.id;
    await member.request('profiles/me', 'PATCH', { audience: 'PRIVATE' });
    expect((await (await owner.request(path + '/posts')).json()).data.items).toEqual([]);
    expect(
      (await (await owner.request(path + '/members')).json()).data.items.some(
        (v: { userId: string }) => v.userId === member.id,
      ),
    ).toBe(false);
    expect((await owner.request('communities/posts/' + postId)).status).toBe(404);
    await member.request('profiles/me', 'PATCH', { audience: 'PUBLIC' });
    expect((await stranger.request(path + '/posts')).status).toBe(404);
    expect(
      (await member.request('communities/posts/' + postId, 'POST', { op: 'vote', option: 1 }))
        .status,
    ).toBe(200);
    expect(
      (
        await owner.request('communities/posts/' + postId, 'POST', {
          op: 'comment',
          requestId: randomUUIDv7(),
          text: 'Hello',
        })
      ).status,
    ).toBe(200);
    expect((await (await member.request('communities/posts/' + postId)).json()).data.votes).toEqual(
      [{ option: 1, count: 1 }],
    );
    const report = await member.request('communities/posts/' + postId, 'POST', {
      op: 'report',
      requestId: randomUUIDv7(),
      reason: 'Test report',
    });
    expect(report.status).toBe(200);
    const reportId = (await report.json()).data.id;
    expect((await member.request(path + '/reports')).status).toBe(404);
    expect((await (await owner.request(path + '/reports')).json()).data.items).toHaveLength(1);
    expect(
      (await owner.request('communities/posts/' + postId, 'POST', { op: 'remove' })).status,
    ).toBe(200);
    expect(
      (
        await owner.request('communities/posts/' + postId, 'POST', {
          op: 'resolveReport',
          reportId,
        })
      ).status,
    ).toBe(200);
    expect((await member.request('communities/posts/' + postId)).status).toBe(404);
    expect((await member.request(path, 'POST', { op: 'ban', userId: owner.id })).status).toBe(404);
    await blocked.request(`friendships/blocks/${owner.id}`, 'POST', {});
    expect(
      (
        await owner.request(path, 'POST', {
          op: 'invite',
          userId: blocked.id,
          requestId: randomUUIDv7(),
        })
      ).status,
    ).toBe(404);
    const invited = await owner.request(path, 'POST', {
      op: 'invite',
      userId: stranger.id,
      requestId: randomUUIDv7(),
    });
    const inviteId = (await invited.json()).data.id;
    expect((await stranger.request(path, 'POST', { op: 'acceptInvite', inviteId })).status).toBe(
      200,
    );
    expect((await owner.request(path, 'POST', { op: 'ban', userId: stranger.id })).status).toBe(
      200,
    );
    expect((await stranger.request(path)).status).toBe(404);
    expect((await stranger.request(path, 'POST', { op: 'join' })).status).toBe(404);
  } finally {
    await f.close();
  }
}, 30000);

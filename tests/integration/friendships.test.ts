import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('serializes accept retries, enforces ownership, cooldown and blocks', async () => {
  const f = await fixture();
  try {
    const [a, b, c] = await Promise.all([f.account(), f.account(), f.account()]);
    const input = { requestId: randomUUIDv7(), userId: b.id };
    const create = await a.request('friendships/requests', 'POST', input);
    expect(create.status).toBe(200);
    const request = (await create.json()).data;
    expect(
      await f.db.securityEvent.count({ where: { userId: a.id, action: 'friend_request_session' } }),
    ).toBe(1);
    expect((await (await a.request('friendships/requests', 'POST', input)).json()).data.id).toBe(
      request.id,
    );
    expect(
      (await c.request(`friendships/requests/${request.id}`, 'POST', { action: 'accept' })).status,
    ).toBe(404);
    const accepted = await Promise.all(
      Array.from({ length: 5 }, () =>
        b.request(`friendships/requests/${request.id}`, 'POST', { action: 'accept' }),
      ),
    );
    expect(accepted.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const pair = [a.id, c.id].sort() as [string, string];
    await f.db.friendship.create({ data: { lowId: pair[0], highId: pair[1] } });
    const first = (await (await a.request('friendships?limit=1')).json()).data;
    const second = (
      await (await a.request('friendships?limit=1&cursor=' + first.nextCursor)).json()
    ).data;
    expect(first.items[0].userId).not.toBe(second.items[0].userId);
    await f.db.friendship.delete({ where: { lowId_highId: { lowId: pair[0], highId: pair[1] } } });
    await b.request('profiles/me', 'PATCH', { audience: 'PRIVATE' });
    expect((await (await a.request('friendships')).json()).data.items).toEqual([]);
    expect((await (await a.request('friendships/requests')).json()).data.items).toEqual([]);
    await b.request('profiles/me', 'PATCH', { audience: 'PUBLIC' });
    expect(
      await f.db.friendship.count({
        where: {
          OR: [
            { lowId: a.id, highId: b.id },
            { lowId: b.id, highId: a.id },
          ],
        },
      }),
    ).toBe(1);
    expect((await b.request(`friendships/blocks/${a.id}`, 'POST', {})).status).toBe(200);
    expect((await (await a.request('friendships')).json()).data.items).toEqual([]);
    expect(
      await f.db.friendship.count({
        where: {
          OR: [
            { lowId: a.id, highId: b.id },
            { lowId: b.id, highId: a.id },
          ],
        },
      }),
    ).toBe(0);
    await f.db.userBlock.delete({ where: { ownerId_targetId: { ownerId: b.id, targetId: a.id } } });
    expect((await a.request(`friendships/${b.id}/remove`, 'POST', {})).status).toBe(200);
    const next = await a.request('friendships/requests', 'POST', {
      requestId: randomUUIDv7(),
      userId: b.id,
    });
    const nextId = (await next.json()).data.id;
    expect(
      (await b.request(`friendships/requests/${nextId}`, 'POST', { action: 'decline' })).status,
    ).toBe(200);
    expect(
      (await a.request('friendships/requests', 'POST', { requestId: randomUUIDv7(), userId: b.id }))
        .status,
    ).toBe(409);
    const expiring = { requestId: randomUUIDv7(), userId: c.id };
    const expiredId = (await (await a.request('friendships/requests', 'POST', expiring)).json())
      .data.id;
    await f.db.friendRequest.update({
      where: { id: expiredId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      (await (await a.request('friendships/requests', 'POST', expiring)).json()).data.status,
    ).toBe('EXPIRED');
    await c.request('profiles/me', 'PATCH', { audience: 'FRIENDS' });
    expect(
      (await a.request('friendships/requests', 'POST', { requestId: randomUUIDv7(), userId: c.id }))
        .status,
    ).toBe(404);
    await c.request('profiles/me', 'PATCH', { audience: 'PUBLIC' });
    expect((await c.request(`friendships/blocks/${a.id}`, 'POST', {})).status).toBe(200);
    expect((await c.request(`friendships/blocks/${a.id}`, 'POST', {})).status).toBe(200);
    expect(
      (await a.request('friendships/requests', 'POST', { requestId: randomUUIDv7(), userId: c.id }))
        .status,
    ).toBe(404);
    expect(
      (await c.request('friendships/requests', 'POST', { requestId: randomUUIDv7(), userId: a.id }))
        .status,
    ).toBe(404);
    expect(
      (await (await a.request('friendships/requests')).json()).data.items.every(
        (r: { senderId: string; recipientId: string }) =>
          r.senderId !== c.id && r.recipientId !== c.id,
      ),
    ).toBe(true);
    await f.db.user.update({
      where: { id: a.id },
      data: { state: 'RESTRICTED', restrictedFeatures: ['friends', 'edit'] },
    });
    expect((await a.request('friendships')).status).toBe(403);
    expect((await a.request('friendships/blocks')).status).toBe(403);
    expect((await a.request('discover/preferences')).status).toBe(403);
  } finally {
    await f.close();
  }
}, 30000);

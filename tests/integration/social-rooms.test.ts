import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('creates one private room on concurrent retries, grants only invitations and honors a later block', async () => {
  const f = await fixture();
  const [host, invited, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
  try {
    const input = {
      clientId: randomUUIDv7(),
      kind: 'PRIVATE',
      title: 'Synthetic private room',
      description: '',
      language: 'ar-EG',
    };
    const roomWrites = await Promise.all(
      Array.from({ length: 4 }, () => host.request('social-rooms', 'POST', input)),
    );
    expect(roomWrites.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    const ids = await Promise.all(
      roomWrites.map(async (response) => (await response.json()).data.id as string),
    );
    expect(new Set(ids).size).toBe(1);
    const id = ids[0]!;
    const path = 'social-rooms/' + id;
    expect(await f.db.socialRoomRole.count({ where: { roomId: id, access: 'HOST' } })).toBe(1);
    expect((await outsider.request(path)).status).toBe(404);
    expect((await outsider.request(path + '/join', 'POST', {})).status).toBe(404);
    expect((await invited.request('settings/interactions', 'PATCH', { roomInvitations: 'NONE' })).status).toBe(200);
    expect((await host.request(path + '/invite', 'POST', { userId: invited.id })).status).toBe(404);
    expect((await invited.request('settings/interactions', 'PATCH', { roomInvitations: 'ANYONE' })).status).toBe(200);
    expect((await host.request(path + '/invite', 'POST', { userId: invited.id })).status).toBe(200);
    const view = await invited.request(path);
    expect(view.status).toBe(200);
    expect((await view.json()).data.members).toEqual([]);
    await f.db.userBlock.create({ data: { ownerId: invited.id, targetId: host.id } });
    expect((await invited.request(path)).status).toBe(404);
    expect((await invited.request(path + '/join', 'POST', {})).status).toBe(404);
  } finally {
    await f.db.socialRoom.deleteMany({ where: { createdById: host.id } });
    await f.close();
  }
});

it('lists a future event, persists registration and refuses early media and speed dating', async () => {
  const f = await fixture();
  const [host, attendee] = await Promise.all([f.account(), f.account()]);
  try {
    const startsAt = new Date(Date.now() + 3600000).toISOString();
    const input = {
      clientId: randomUUIDv7(),
      kind: 'SCHEDULED',
      startsAt,
      title: 'Synthetic scheduled room',
      description: '',
      language: 'en',
    };
    const creation = await host.request('social-rooms', 'POST', input);
    expect(creation.status).toBe(200);
    const { id } = (await creation.json()).data;
    const list = await (await attendee.request('social-rooms/scheduled')).json();
    expect(list.data.items).toContainEqual(
      expect.objectContaining({ id, startsAt, registered: false }),
    );
    expect((await attendee.request('social-rooms/' + id + '/register', 'POST', {})).status).toBe(
      200,
    );
    const detail = await (await attendee.request('social-rooms/' + id)).json();
    expect(detail.data.registered).toBe(true);
    expect((await attendee.request('social-rooms/' + id + '/join', 'POST', {})).status).toBe(403);
    const datingAttempt = { ...input, startsAt: undefined, kind: 'SPEED_DATING' };
    expect((await host.request('social-rooms', 'POST', datingAttempt)).status).toBe(403);
  } finally {
    await f.db.socialRoom.deleteMany({ where: { createdById: host.id } });
    await f.close();
  }
});

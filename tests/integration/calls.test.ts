import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { callMediaName, maintainCalls } from '../../apps/api/src/calls/calls.repository';
import { configuredLiveKit } from '../../apps/api/src/livekit/livekit.module';
import { publishMediaControls } from '../../packages/livekit/src/control';
import { events } from '../../packages/event-contracts/src';
import { fixture } from './profile-fixture';

it('requires callee consent, authorizes scoped tokens, and terminates both callers', async () => {
  const f = await fixture();
  const [caller, callee, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
  let id: string | undefined;
  try {
    const start = { clientId: randomUUIDv7(), mode: 'AUDIO', invitees: [callee.id] };
    expect((await callee.request('settings/interactions', 'PATCH', { incomingCalls: 'FRIENDS' })).status).toBe(200);
    expect((await caller.request('calls', 'POST', start)).status).toBe(404);
    expect((await callee.request('settings/interactions', 'PATCH', { incomingCalls: 'ANYONE' })).status).toBe(200);
    const attempts = await Promise.all([
      caller.request('calls', 'POST', start),
      caller.request('calls', 'POST', start),
    ]);
    expect(attempts.map(({ status }) => status)).toEqual([200, 200]);
    const [first, second] = await Promise.all(attempts.map((response) => response.json()));
    expect(first.data.id).toBe(second.data.id);
    id = first.data.id as string;
    const path = 'calls/' + id;
    expect((await caller.request(path + '/token', 'POST', {})).status).toBe(403);
    expect((await outsider.request(path + '/actions', 'POST', { op: 'accept' })).status).toBe(404);
    const incoming = await (await callee.request('calls/incoming')).json();
    expect(incoming.data.items).toContainEqual(
      expect.objectContaining({ id, viewerState: 'INVITED' }),
    );
    expect((await callee.request(path + '/token', 'POST', {})).status).toBe(403);
    expect((await callee.request(path + '/actions', 'POST', { op: 'accept' })).status).toBe(200);
    const grant = await caller.request(path + '/token', 'POST', {});
    expect(grant.status).toBe(200);
    const { token } = (await grant.json()).data as { token: string };
    const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
    expect(claims).toMatchObject({
      sub: caller.id,
      video: { room: callMediaName(id), canPublishSources: ['microphone'] },
    });
    expect((await callee.request(path + '/actions', 'POST', { op: 'hangup' })).status).toBe(200);
    for (const person of [caller, callee]) {
      expect((await (await person.request(path)).json()).data.state).toBe('ENDED');
      expect((await person.request(path + '/token', 'POST', {})).status).toBe(403);
    }
  } finally {
    if (id) {
      await configuredLiveKit()?.close(callMediaName(id));
      await f.db.outboxEvent.deleteMany({
        where: { eventType: events.mediaControlRequested, aggregateId: id },
      });
    }
    await f.db.outboxEvent.deleteMany({
      where: { eventType: events.callChanged, aggregateId: { in: [caller.id, callee.id] } },
    });
    await f.close();
  }
}, 20000);

it('persists group declines and misses, denies blocked invites, and ends an active call after a block', async () => {
  const f = await fixture();
  const [caller, first, second] = await Promise.all([f.account(), f.account(), f.account()]);
  let activeId: string | undefined;
  try {
    const start = (invitees: string[]) =>
      caller.request('calls', 'POST', { clientId: randomUUIDv7(), mode: 'VIDEO', invitees });
    const group = await start([first.id, second.id]);
    expect(group.status).toBe(200);
    const { id } = (await group.json()).data;
    expect((await first.request(`calls/${id}/actions`, 'POST', { op: 'decline' })).status).toBe(
      200,
    );
    await f.db.call.update({ where: { id }, data: { ringUntil: new Date(Date.now() - 1) } });
    expect((await second.request(`calls/${id}/actions`, 'POST', { op: 'accept' })).status).toBe(
      409,
    );
    await maintainCalls(f.db);
    const groupRow = await f.db.call.findUnique({
      where: { id },
      include: { participants: { orderBy: { position: 'asc' } } },
    });
    expect(groupRow?.state).toBe('MISSED');
    expect(groupRow?.participants.map(({ state }) => state)).toEqual([
      'LEFT',
      'DECLINED',
      'MISSED',
    ]);

    const direct = await start([first.id]);
    activeId = (await direct.json()).data.id;
    expect(
      (await first.request(`calls/${activeId}/actions`, 'POST', { op: 'accept' })).status,
    ).toBe(200);
    await f.db.userBlock.create({ data: { ownerId: first.id, targetId: caller.id } });
    expect((await start([first.id])).status).toBe(404);
    expect((await caller.request(`calls/${activeId}/token`, 'POST', {})).status).toBe(404);
    await maintainCalls(f.db);
    expect(
      await f.db.call.findUnique({ where: { id: activeId }, select: { state: true } }),
    ).toEqual({ state: 'ENDED' });
    const media = configuredLiveKit();
    if (media) await publishMediaControls(f.db, media);
  } finally {
    if (activeId)
      await f.db.outboxEvent.deleteMany({
        where: { eventType: events.mediaControlRequested, aggregateId: activeId },
      });
    await f.db.outboxEvent.deleteMany({
      where: {
        eventType: events.callChanged,
        aggregateId: { in: [caller.id, first.id, second.id] },
      },
    });
    await f.close();
  }
}, 20000);

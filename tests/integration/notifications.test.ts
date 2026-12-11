import { randomUUIDv7 } from 'node:crypto';
import { it, expect, vi } from 'vitest';
import { fixture } from './profile-fixture';
import { events } from '../../packages/event-contracts/src';
import { defaults } from '../../packages/validation/src';
import { publishStream } from '../../apps/worker/src/stream';
import { startNotifications } from '../../apps/worker/src/notification-queue';
import { dispatch } from '../../apps/worker/src/notifications';
import { localProviders } from '../../apps/worker/src/providers';
it('filters requested events, schedules quiet delivery, isolates the inbox and delivers login once through BullMQ', async () => {
  const f = await fixture();
  const [a, b] = await Promise.all([f.account(), f.account()]);
  const { db } = f;
  const userId = a.id;
  const change = (data: unknown) => a.request('notifications', 'POST', data);
  const list = async () => (await (await a.request('notifications')).json()).data;
  const publish = () => publishStream(db, async () => {}, userId);
  const add = (category: string, extra: object = {}, expiresAt = new Date(Date.now() + 86400000)) =>
    db.outboxEvent.create({
      data: {
        aggregateId: userId,
        eventType: events.notificationRequested,
        correlationId: randomUUIDv7(),
        schemaVersion: 1,
        payload: { category, expiresAt: expiresAt.toISOString(), ...extra },
      },
    });
  const email = vi.fn(async () => {}),
    push = vi.fn(async () => 'sent' as const);
  let worker: ReturnType<typeof startNotifications> | undefined;
  try {
    expect(
      (await change({ action: 'preferences', settings: { ...defaults, disabled: ['security'] } }))
        .status,
    ).toBe(400);
    const min = Math.floor(Date.now() / 60000) % 1440;
    const settings = {
      ...defaults,
      disabled: ['games'],
      quiet: { start: (min + 1439) % 1440, end: (min + 10) % 1440 },
    };
    expect((await change({ action: 'preferences', settings })).ok).toBe(true);
    await db.userMute.create({ data: { ownerId: userId, targetId: b.id } });
    await Promise.all([
      add('games'),
      add('social', { actorId: b.id }),
      add('rooms', {}, new Date(0)),
      add('system'),
    ]);
    await Promise.all([publish(), publish()]);
    const page = await list();
    expect(page.items).toHaveLength(1);
    expect(page.unread).toBe(1);
    const { id } = page.items[0];
    const quiet = await db.notificationDelivery.findFirstOrThrow({ where: { notificationId: id } });
    expect(+quiet.dueAt).toBeGreaterThan(Date.now());
    await dispatch(db, quiet.id, {});
    expect(
      (await db.notificationDelivery.findUniqueOrThrow({ where: { id: quiet.id } })).state,
    ).toBe('pending');
    expect((await b.request('notifications', 'POST', { action: 'read', id })).status).toBe(404);
    await Promise.all([change({ action: 'read', id }), change({ action: 'read', id })]);
    expect((await list()).unread).toBe(0);
    expect((await change({ action: 'clear', id })).ok).toBe(true);
    expect((await list()).items).toEqual([]);
    await change({ action: 'preferences', settings: { ...defaults, email: true, push: true } });
    const address = userId + '@example.test';
    await db.authIdentity.create({
      data: { userId, kind: 'email', value: address, verifiedAt: new Date() },
    });
    const device = {
      endpoint: 'https://fcm.googleapis.com/' + userId,
      auth: 'a'.repeat(22),
      p256dh: 'b'.repeat(87),
    };
    vi.stubEnv('VAPID_PUBLIC_KEY', 'x'.repeat(87));
    vi.stubEnv('VAPID_PRIVATE_KEY', 'y'.repeat(43));
    vi.stubEnv('VAPID_SUBJECT', 'mailto:test@example.test');
    const subscribe = { action: 'subscribe', device };
    expect((await change(subscribe)).ok).toBe(true);
    expect((await b.request('notifications', 'POST', subscribe)).status).toBe(403);
    expect((await change({ action: 'unsubscribe', endpoint: device.endpoint })).ok).toBe(true);
    expect((await list()).preferences.push).toBe(false);
    expect((await change(subscribe)).ok).toBe(true);
    vi.unstubAllEnvs();
    await db.outboxEvent.create({
      data: {
        aggregateId: userId,
        eventType: events.newLogin,
        correlationId: randomUUIDv7(),
        schemaVersion: 1,
        payload: {},
      },
    });
    await Promise.all([publish(), publish()]);
    const login = (await list()).items[0];
    expect(login.kind).toBe('login');
    worker = startNotifications(
      db,
      process.env.REDIS_QUEUE_URL!,
      { email: { send: email }, push: { send: push } },
      'notice-' + userId,
      userId,
    );
    await expect
      .poll(
        () => db.notificationDelivery.count({ where: { notificationId: login.id, state: 'sent' } }),
        { timeout: 12000 },
      )
      .toBe(3);
    expect(email).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledTimes(1);
    await publish();
    const event = await db.userEvent.findFirstOrThrow({ where: { userId, sequence: 2 } });
    expect(event.envelope).toMatchObject({
      eventType: events.notificationCreated,
      payload: { id: login.id },
    });
    expect(JSON.stringify(event.envelope)).not.toContain(address);
    if (process.env.CI) await localProviders().email!.send(address, randomUUIDv7());
  } finally {
    vi.unstubAllEnvs();
    await worker?.close();
    await db.outboxEvent.deleteMany({ where: { aggregateId: userId } });
    await db.userMute.deleteMany({ where: { ownerId: userId } });
    await db.authIdentity.deleteMany({ where: { userId } });
    await f.close();
  }
}, 35000);

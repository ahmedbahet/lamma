import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { storage } from '../../packages/config/src/storage';
import { Redis } from '../../apps/game-runtime/src/cache';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { processPrivacyErasure } from '../../apps/worker/src/privacy-erasure';
import { events } from '../../packages/event-contracts/src';
import { mediaLimits } from '../../packages/config/src/media-limits';
import { fixture } from './profile-fixture';

it('erases only the due confirmed fixture across the database, storage, cache and search', async () => {
  for (const key of ['DATABASE_URL', 'REDIS_URL', 'STORAGE_ENDPOINT']) {
    const url = new URL(process.env[key]!);
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') throw Error('Local fixture required');
  }
  if (process.env.NODE_ENV === 'production') throw Error('Development fixture required');
  const f = await fixture();
  const store = storage();
  const cache = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1 });
  const objects: string[] = [];
  let ownerId: string | undefined;
  let requestId: string | undefined;
  let reminderId: string | undefined;
  try {
    const [owner, staff] = await Promise.all([f.account(), f.account()]);
    ownerId = owner.id;
    const password = 'Synthetic ' + randomUUIDv7();
    const hash = await new PasswordService({ contains: async () => false }).hash(password);
    await f.db.passwordCredential.create({ data: { userId: owner.id, hash } });
    await f.db.subscription.create({ data: { userId: owner.id, plan: 'plus_monthly' } });
    await f.db.datingProfile.create({
      data: { userId: owner.id, biography: 'Synthetic biography', gender: 'man', region: 'Cairo', language: 'ar-EG' },
    });
    await f.db.feedPreference.create({ data: { userId: owner.id, mode: 'chronological' } });
    const ticket = await f.db.supportTicket.create({
      data: { ownerId: owner.id, requestId: randomUUIDv7(), category: 'ACCOUNT', subject: 'Synthetic ticket' },
    });
    const reminder = await f.db.outboxEvent.create({
      data: {
        eventType: events.notificationRequested, aggregateId: staff.id, schemaVersion: 1,
        correlationId: randomUUIDv7(),
        payload: { actorId: owner.id, category: 'messaging', expiresAt: new Date(Date.now() + 60000).toISOString() },
      },
    });
    reminderId = reminder.id;
    const asset = await f.db.mediaAsset.create({
      data: { ownerId: owner.id, key: randomUUIDv7(), bytes: 3, state: 'READY',
        photo: { create: { slot: 1 } } },
    });
    objects.push('media/' + asset.id + '/thumbnail.webp', 'quarantine/' + asset.id);
    await Promise.all(objects.map((key) => store.put(key, Buffer.from('abc'))));
    await cache.zadd('presence:user:' + owner.id, Date.now() + 30000, 'synthetic');
    await cache.zadd('presence:expiry', Date.now() + 30000, owner.id);
    const deletionPath = 'settings/privacy-rights/deletion';
    expect((await owner.request(deletionPath, 'POST', { password, confirmed: true })).status).toBe(200);
    expect(await f.db.subscription.findUnique({ where: { userId: owner.id } })).toMatchObject({
      canceledAt: expect.any(Date),
    });
    const request = await f.db.accountDeletionRequest.findUniqueOrThrow({ where: { userId: owner.id } });
    requestId = request.id;
    const sixMonths = await f.db.$queryRaw<{ due: Date }[]>`
      SELECT (('2026-08-31T14:15:00Z'::timestamptz AT TIME ZONE 'UTC') + INTERVAL '6 months')
        AT TIME ZONE 'UTC' AS due
    `;
    expect(sixMonths[0]!.due.toISOString()).toBe('2027-02-28T14:15:00.000Z');
    expect(request.eraseAt.getTime()).toBeGreaterThan(request.requestedAt.getTime() + 180 * 86400000);
    expect(await processPrivacyErasure(f.db, store, cache, new Date(), request.id)).toBe(false);
    const path = deletionPath + '/' + request.id + '/expedite';
    const session = await f.db.session.findFirstOrThrow({ where: { userId: staff.id } });
    await f.db.moderationReviewGrant.create({ data: { sessionId: session.id, role: 'moderator', mfaAt: new Date() } });
    expect((await staff.request(path, 'POST', {})).status).toBe(403);
    await f.db.moderationReviewGrant.update({ where: { sessionId: session.id }, data: { role: 'admin' } });
    for (let i = 0; i < 2; i++) expect((await staff.request(path, 'POST', {})).status).toBe(200);
    expect(await f.db.auditLog.count({
      where: { resourceId: request.id, actorId: staff.id, action: 'privacy.erasure_expedited' },
    })).toBe(1);
    expect(await processPrivacyErasure(f.db, store, cache, new Date(), request.id)).toBe(false);
    expect(await store.list(objects[0]!)).toContain(objects[0]);
    const afterUploadExpiry = new Date(Date.now() + (mediaLimits.uploadGrantSeconds + 2) * 1000);
    expect(await processPrivacyErasure(f.db, store, cache, afterUploadExpiry, request.id)).toBe(true);
    expect(await processPrivacyErasure(f.db, store, cache, new Date(), request.id)).toBe(false);
    expect(await f.db.user.findUnique({ where: { id: owner.id } })).toMatchObject({ state: 'DELETED' });
    expect(await f.db.userProfile.count({ where: { userId: owner.id } })).toBe(0);
    expect(await f.db.passwordCredential.count({ where: { userId: owner.id } })).toBe(0);
    expect(await f.db.mediaAsset.count({ where: { id: asset.id } })).toBe(0);
    expect(await f.db.datingProfile.count({ where: { userId: owner.id } })).toBe(0);
    expect(await f.db.feedPreference.count({ where: { userId: owner.id } })).toBe(0);
    expect(await f.db.supportTicket.count({ where: { id: ticket.id } })).toBe(0);
    expect(await f.db.subscription.count({ where: { userId: owner.id } })).toBe(0);
    expect(await f.db.outboxEvent.count({ where: { id: reminder.id } })).toBe(0);
    for (const key of objects) expect(await store.list(key)).not.toContain(key);
    expect(await cache.exists('presence:user:' + owner.id)).toBe(0);
    expect(await cache.zscore('presence:expiry', owner.id)).toBeNull();
    expect((await staff.request('profiles/' + owner.username)).status).toBe(404);
    const search = await staff.request('search?category=users&q=' + encodeURIComponent(owner.username));
    expect(search.status).toBe(200);
    expect((await search.json()).data.users.items).not.toContainEqual(expect.objectContaining({ id: owner.id }));
    expect(await f.db.userProfile.count({ where: { userId: staff.id } })).toBe(1);
  } finally {
    await Promise.all(objects.map((key) => store.remove(key)));
    if (ownerId) {
      await cache.del('presence:user:' + ownerId);
      await cache.zrem('presence:expiry', ownerId);
      await f.db.passwordCredential.deleteMany({ where: { userId: ownerId } });
    }
    if (requestId) await f.db.auditLog.deleteMany({ where: { resourceId: requestId } });
    if (reminderId) await f.db.outboxEvent.deleteMany({ where: { id: reminderId } });
    cache.disconnect();
    await f.close();
  }
}, 90000);

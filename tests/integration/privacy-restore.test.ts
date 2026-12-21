import { protectPhone, openPhone } from '../../apps/api/src/auth/phone';
import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { database } from '../../packages/database/src';
import { isolatedRestore } from '../../packages/database/src/privacy-restore';
import { storage } from '../../packages/config/src/storage';
import { Redis } from '../../apps/game-runtime/src/cache';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { processPrivacyErasure } from '../../apps/worker/src/privacy-erasure';
import { reconcileRestore, sealForRestore } from '../../apps/worker/src/privacy-restore';
import { fixture } from './profile-fixture';

async function login(base: string, phone: string, password: string) {
  const guest = await fetch(base + 'auth/bootstrap');
  const cookie = guest.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  const { data: { csrf } } = await guest.json();
  return fetch(base + 'auth/login', {
    method: 'POST', body: JSON.stringify({ phone, password }),
    headers: { cookie, origin: 'http://127.0.0.1:3000', 'x-csrf-token': csrf, 'content-type': 'application/json' },
  });
}

const target = new URL(process.env.DATABASE_URL!);
it.skipIf(!/^\/lamma_p19_(privacy|restore)_[a-f0-9]{12}$/.test(target.pathname))(
  'blocks reopening until completed and pending deletions survive an isolated pre-deletion restore', async () => {
    for (const key of ['DATABASE_URL', 'STORAGE_ENDPOINT', 'REDIS_URL']) {
      if (!['127.0.0.1', 'localhost'].includes(new URL(process.env[key]!).hostname)) throw Error('Local only');
    }
    if (process.env.NODE_ENV === 'production' || process.env.PAYMENT_PROVIDER !== 'mock') throw Error('Mock only');
    const f = await fixture();
    const db = f.db;
    const cache = new Redis(process.env.REDIS_URL!);
    const store = storage();
    let key: string | undefined;
    let running = true;
    try {
      const [owner, pending, admin] = await Promise.all([f.account(), f.account(), f.account()]);
      const password = 'Synthetic ' + randomUUIDv7();
      const hash = await new PasswordService({ contains: async () => false }).hash(password);
      const identities = [];
      for (const userId of [owner.id, pending.id]) {
        const phone = '+1999' + String(BigInt('0x' + randomUUIDv7().slice(-12)) % 10000000000n).padStart(10, '0');
        identities.push(await db.authIdentity.create({ data: { userId, kind: 'phone', ...protectPhone(phone), verifiedAt: new Date() } }));
        await db.passwordCredential.create({ data: { userId, hash } });
        expect((await login(f.base, phone, password)).status).toBe(200);
      }
      const asset = await db.mediaAsset.create({ data: {
        ownerId: owner.id, key: randomUUIDv7(), bytes: 3, state: 'READY',
        updatedAt: new Date(Date.now() - 3600000), photo: { create: { slot: 0, audience: 'PUBLIC' } },
      } });
      key = 'media/' + asset.id + '/display.webp';
      await store.put(key, Buffer.from('abc'));
      const link = 'media/links/' + asset.id + '?variant=display';
      expect((await owner.request(link)).status).toBe(200);
      const search = (username: string) => 'search?category=users&q=' + encodeURIComponent(username);
      expect((await (await admin.request(search(owner.username))).json()).data.users.items)
        .toContainEqual(expect.objectContaining({ id: owner.id }));

      // Only the public fixture rows and their media are in the logical snapshot.
      const ids = [owner.id, pending.id];
      const where = { userId: { in: ids } };
      const snapshot = {
        users: await db.user.findMany({ where: { id: { in: ids } } }),
        profiles: await db.userProfile.findMany({ where }),
        credentials: await db.passwordCredential.findMany({ where }),
        identities, sessions: await db.session.findMany({ where }),
        photo: await db.userPhoto.findUniqueOrThrow({ where: { assetId: asset.id } }),
        asset, bytes: await store.get(key),
        marker: (await db.$queryRaw<{ lineage: string; revision: bigint }[]>`
          SELECT lineage, revision FROM public.privacy_snapshot_marker
        `)[0]!,
      };
      const path = 'settings/privacy-rights/deletion';
      for (const account of [owner, pending]) {
        expect((await account.request(path, 'POST', { password, confirmed: true })).status).toBe(200);
      }
      const original = await db.accountDeletionRequest.findUniqueOrThrow({ where: { userId: pending.id } });
      const request = await db.accountDeletionRequest.findUniqueOrThrow({ where: { userId: owner.id } });
      const session = await db.session.findFirstOrThrow({ where: { userId: admin.id } });
      await db.moderationReviewGrant.create({ data: { role: 'admin', sessionId: session.id, mfaAt: new Date() } });
      expect((await admin.request(path + '/' + request.id + '/expedite', 'POST', {})).status).toBe(200);
      expect(await processPrivacyErasure(db, store, cache, new Date(), request.id)).toBe(true);
      const completed = await db.accountDeletionRequest.findUniqueOrThrow({ where: { id: request.id } });
      expect(await store.list(key)).toEqual([]);
      await expect(sealForRestore()).rejects.toThrow('STOP_APPLICATION_BEFORE_RESTORE');
      await f.stopForRestore();
      running = false;
      await sealForRestore();

      // Load the older rows while the ordinary application pool is locked out.
      await isolatedRestore(async tx => {
        await tx.accountDeletionRequest.deleteMany({ where });
        await tx.auditLog.deleteMany({ where: { resourceId: request.id } });
        for (const { id, state } of snapshot.users) await tx.user.update({ where: { id }, data: { state } });
        await tx.userProfile.createMany({ data: snapshot.profiles, skipDuplicates: true });
        await tx.authIdentity.createMany({ data: snapshot.identities, skipDuplicates: true });
        await tx.passwordCredential.createMany({ data: snapshot.credentials, skipDuplicates: true });
        for (const row of snapshot.sessions) await tx.session.upsert({
          where: { id: row.id }, create: row, update: { revokedAt: row.revokedAt },
        });
        await tx.mediaAsset.create({ data: snapshot.asset });
        await tx.userPhoto.create({ data: snapshot.photo });
        await tx.$executeRaw`UPDATE public.privacy_snapshot_marker SET revision = ${snapshot.marker.revision},
          lineage = 'wrong-snapshot'`;
      });
      await store.put(key, snapshot.bytes);
      await cache.zadd('presence:user:' + owner.id, Date.now() + 30000, 'fixture');
      await expect(reconcileRestore()).rejects.toThrow('UNVERIFIED_DELETION_REGISTER');
      const closed = database();
      try {
        await expect(closed.user.findFirst()).rejects.toThrow();
      } finally {
        await closed.$disconnect();
      }
      await isolatedRestore(async tx => {
        expect(await tx.userProfile.count({ where })).toBe(2);
        expect(await tx.passwordCredential.count({ where })).toBe(2);
        await tx.$executeRaw`UPDATE public.privacy_snapshot_marker SET lineage = ${snapshot.marker.lineage}`;
      });
      expect(await store.list(key)).toEqual([key]);
      expect(await reconcileRestore()).toBeGreaterThanOrEqual(2);
      const reopened = await fixture();
      try {
        const viewer = await reopened.account();
        const restored = reopened.db;
        for (const identity of snapshot.identities) {
          const denied = await login(reopened.base, openPhone(identity.value, identity.phoneCipher), password);
          expect(denied.status).toBe(400);
          expect((await denied.json()).error.code).toBe('AUTH_FAILED');
        }
        for (const user of [owner, pending]) {
          const result = await viewer.request(search(user.username));
          expect(result.status).toBe(200);
          expect((await result.json()).data.users.items).not.toContainEqual(expect.objectContaining({ id: user.id }));
          expect((await viewer.request('profiles/' + user.username)).status).toBe(404);
          expect((await fetch(reopened.base + link, { headers: { cookie: user.cookie } })).status).toBe(403);
        }
        expect((await viewer.request(link)).status).toBe(404);
        expect(await store.list(key)).toEqual([]);
        expect(await cache.exists('presence:user:' + owner.id)).toBe(0);
        expect(await restored.mediaAsset.count({ where: { ownerId: owner.id } })).toBe(0);
        expect(await restored.accountDeletionRequest.findUnique({ where: { id: request.id } })).toEqual(completed);
        expect(await restored.auditLog.count({ where: { resourceId: request.id, actorId: admin.id } })).toBe(1);
        expect(await restored.accountDeletionRequest.findUnique({ where: { id: original.id } })).toEqual(original);
        expect(await restored.user.findUnique({ where: { id: pending.id } })).toMatchObject({ state: 'DELETION_PENDING' });
        expect(await restored.userProfile.count({ where: { userId: pending.id } })).toBe(1);
        expect(await restored.session.count({ where: { ...where, revokedAt: null } })).toBe(0);
      } finally {
        await reopened.close();
      }
    } finally {
      if (running) await f.stopForRestore();
      if (key) await store.remove(key);
      cache.disconnect();
    }
  }, 120000);

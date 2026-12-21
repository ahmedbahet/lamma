import { Redis } from 'ioredis';
import { storage } from '@lamma/config/storage';
import type { Transaction } from '@lamma/database';
import { isolatedRestore } from '@lamma/database/privacy-restore';
import { restrictForDeletion } from '@lamma/api/privacy-rights';
import { clearDeletionPresence, eraseDeletionBatch } from './privacy-erasure';

type Entry = {
  id: string;
  userId: string;
  requestedAt: Date;
  eraseAt: Date;
  expeditedBy: string | null;
  erasedAt: Date | null;
};

async function verifyRegister(tx: Transaction) {
  const mismatch = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM privacy_guard.deletions d
    FULL JOIN public.account_deletion_requests r ON r.id = d.request_id
    WHERE d.user_id IS DISTINCT FROM r.user_id OR d.requested_at IS DISTINCT FROM r.requested_at
      OR d.erase_at IS DISTINCT FROM r.erase_at OR d.erased_at IS DISTINCT FROM r.erased_at
      OR d.expedited_by IS DISTINCT FROM r.expedited_by LIMIT 1
  `;
  if (mismatch.length) throw Error('PRIVACY_REGISTER_MISMATCH');
}

// Commit this separately BEFORE loading the public snapshot. A failed replay cannot undo it.
export function sealForRestore() {
  return isolatedRestore(async tx => {
    await verifyRegister(tx);
    const closed = await tx.$executeRaw`
      UPDATE privacy_guard.control c SET seal = v.checksum
      FROM privacy_guard.manifest v, public.privacy_snapshot_marker m
      WHERE c.seal IS NULL AND c.lineage = m.lineage AND c.revision = m.revision
    `;
    if (closed !== 1) throw Error('INVALID_RESTORE_STATE');
  });
}

async function replay(tx: Transaction, row: Entry, cache: Redis, now: Date) {
  const { id, userId, requestedAt, eraseAt, expeditedBy, erasedAt } = row;
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { state: true } });
  const prior = await tx.accountDeletionRequest.findUnique({ where: { userId } });
  if ((prior && (prior.id !== id || prior.eraseAt < eraseAt || (prior.erasedAt && !erasedAt))) ||
      (user.state === 'DELETED' && !erasedAt)) throw Error('INCONSISTENT_RESTORE');
  const data = { requestedAt, eraseAt, expeditedBy, expeditedAt: expeditedBy ? eraseAt : null, erasedAt: null };
  await tx.accountDeletionRequest.upsert({
    where: { userId }, create: { id, userId, ...data }, update: data,
  });
  if (expeditedBy) {
    const audit = { resourceId: id, actorId: expeditedBy, action: 'privacy.erasure_expedited', occurredAt: eraseAt };
    if (!(await tx.auditLog.count({ where: audit }))) await tx.auditLog.create({ data: audit });
  }
  await restrictForDeletion(tx, userId, id, requestedAt);
  if (erasedAt || eraseAt <= now) {
    const store = storage();
    let remaining = await tx.mediaAsset.count({ where: { ownerId: userId } });
    while (!(await eraseDeletionBatch(tx, store, cache, row, now, erasedAt ?? now))) {
      const next = await tx.mediaAsset.count({ where: { ownerId: userId } });
      if (next >= remaining) throw Error('RESTORE_MEDIA_NOT_READY');
      remaining = next;
    }
    if (!erasedAt) {
      const count = await tx.$executeRaw`
        UPDATE privacy_guard.deletions SET erased_at = ${now}
        WHERE request_id = ${id}::uuid AND erased_at IS NULL AND erase_at <= ${now}
      `;
      if (count !== 1) throw Error('INCONSISTENT_RESTORE');
    }
  } else {
    await clearDeletionPresence(cache, userId);
  }
  if (await cache.exists('presence:user:' + userId) ||
      await cache.zscore('presence:expiry', userId) !== null) throw Error('RESTORE_CACHE_NOT_CLEARED');
}

export async function reconcileRestore() {
  for (const key of ['REDIS_URL', 'STORAGE_ENDPOINT']) {
    if (!['localhost', '127.0.0.1'].includes(new URL(process.env[key]!).hostname))
      throw Error('LOCAL_RESTORE_REQUIRED');
  }
  return isolatedRestore(async tx => {
    const valid = await tx.$queryRaw<{ ok: boolean }[]>`
      SELECT c.seal = v.checksum AND m.lineage = c.lineage AND m.revision <= c.revision AS ok
      FROM privacy_guard.control c, privacy_guard.manifest v, public.privacy_snapshot_marker m
    `;
    if (valid.length !== 1 || !valid[0]?.ok) throw Error('UNVERIFIED_DELETION_REGISTER');
    const entries = await tx.$queryRaw<Entry[]>`
      SELECT request_id AS id, user_id AS "userId", requested_at AS "requestedAt",
        erase_at AS "eraseAt", expedited_by AS "expeditedBy", erased_at AS "erasedAt"
      FROM privacy_guard.deletions ORDER BY user_id
    `;
    const cache = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1, commandTimeout: 5000 });
    try {
      for (const entry of entries) await replay(tx, entry, cache, new Date());
    } finally {
      cache.disconnect();
    }
    await verifyRegister(tx);
    const invalid = await tx.$queryRaw<{ invalid: number }[]>`
      SELECT 1 AS invalid FROM privacy_guard.deletions d
      LEFT JOIN public.users u ON u.id = d.user_id
      WHERE u.id IS NULL
        OR EXISTS (SELECT 1 FROM public.sessions WHERE user_id = d.user_id AND revoked_at IS NULL)
        OR EXISTS (SELECT 1 FROM public.data_export_requests WHERE user_id = d.user_id)
        OR EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = d.user_id AND canceled_at IS NULL)
        OR (d.erased_at IS NULL AND (u.state <> 'DELETION_PENDING' OR d.erase_at <= clock_timestamp()))
        OR (d.erased_at IS NOT NULL AND (u.state <> 'DELETED'
          OR EXISTS (SELECT 1 FROM public.user_profiles WHERE user_id = d.user_id)
          OR EXISTS (SELECT 1 FROM public.password_credentials WHERE user_id = d.user_id)
          OR EXISTS (SELECT 1 FROM public.auth_identities WHERE user_id = d.user_id)
          OR EXISTS (SELECT 1 FROM public.media_assets WHERE owner_id = d.user_id)))
      LIMIT 1
    `;
    if (invalid.length) throw Error('RESTORE_VERIFICATION_FAILED');
    const opened = await tx.$executeRaw`
      WITH reopened AS (
        UPDATE privacy_guard.control SET revision = revision + 1, seal = NULL
        WHERE seal IS NOT NULL RETURNING revision, lineage
      )
      UPDATE public.privacy_snapshot_marker m SET revision = r.revision
      FROM reopened r WHERE m.lineage = r.lineage
    `;
    if (opened !== 1) throw Error('RESTORE_VERIFICATION_FAILED');
    return entries.length;
  });
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/worker/src/privacy-restore.ts')) {
  try {
    if (process.argv[2] === 'seal') await sealForRestore();
    else if (process.argv[2] === 'reconcile') await reconcileRestore();
    else throw Error('INVALID_RESTORE_COMMAND');
  } catch {
    process.stderr.write('Privacy restore failed. Keep the target isolated.\n');
    process.exitCode = 1;
  }
}

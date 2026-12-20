import { Redis } from 'ioredis';
import type { database, Transaction } from '@lamma/database';
import { mediaLimits } from '@lamma/config/media-limits';
import { storage } from '@lamma/config/storage';
import { log } from '@lamma/observability';

type DB = ReturnType<typeof database>;
type Store = Pick<ReturnType<typeof storage>, 'list' | 'remove'>;
type Cache = Pick<Redis, 'multi'>;
const batchSize = 6;

async function eraseMedia(tx: Transaction, store: Store, userId: string, now: Date) {
  const assets = await tx.$queryRaw<{ id: string; state: string; updatedAt: Date }[]>`
    SELECT id, state, updated_at AS "updatedAt" FROM media_assets
    WHERE owner_id = ${userId}::uuid ORDER BY id LIMIT ${batchSize} FOR UPDATE
  `;
  if (assets.some(({ state, updatedAt }) => state === 'PROCESSING' ||
      (state === 'UPLOAD_PENDING' && now.getTime() - updatedAt.getTime() <= (mediaLimits.uploadGrantSeconds + 1) * 1000)))
    return false;
  for (const { id } of assets) {
    const prefix = 'media/' + id + '/';
    const quarantine = 'quarantine/' + id;
    const keys = await store.list(prefix);
    if (keys.some((key) => !key.startsWith(prefix))) throw Error('UNAVAILABLE');
    await Promise.all([store.remove(quarantine), ...keys.map((key) => store.remove(key))]);
    if ((await store.list(prefix)).length || (await store.list(quarantine)).includes(quarantine))
      throw Error('UNAVAILABLE');
    await tx.userPhoto.deleteMany({ where: { ownerId: userId, assetId: id } });
    await tx.storyMedia.deleteMany({ where: { ownerId: userId, assetId: id } });
    await tx.messageAttachment.deleteMany({ where: { assetId: id } });
    await tx.mediaAsset.delete({ where: { id } });
  }
  return !(await tx.mediaAsset.findFirst({ where: { ownerId: userId }, select: { id: true } }));
}

async function eraseAccountData(tx: Transaction, id: string, now: Date) {
  const userId = { userId: id };
  await tx.verificationChallenge.deleteMany({ where: { session: userId } });
  await tx.session.deleteMany({ where: userId });
  await tx.authIdentity.deleteMany({ where: userId });
  await tx.passwordCredential.deleteMany({ where: userId });
  await tx.passkey.deleteMany({ where: userId });
  await tx.consentRecord.deleteMany({ where: userId });
  await tx.policyAcceptance.deleteMany({ where: userId });
  await tx.securityEvent.deleteMany({ where: userId });
  await tx.userProfile.deleteMany({ where: userId });
  await tx.userInteractionSettings.deleteMany({ where: userId });
  await tx.pushSubscription.deleteMany({ where: userId });
  await tx.notificationPreference.deleteMany({ where: userId });
  await tx.notification.deleteMany({ where: { OR: [userId, { actorId: id }] } });
  await tx.userEvent.deleteMany({ where: userId });
  await tx.dataExportRequest.deleteMany({ where: userId });
  await tx.riskSignal.deleteMany({ where: { OR: [{ subjectId: id }, { lowUserId: id }, { highUserId: id }] } });
  await tx.story.deleteMany({ where: { ownerId: id } });
  await tx.message.updateMany({
    where: { senderId: id },
    data: {
      ciphertext: null, interactiveTargetId: null, interactiveKind: null, forwarded: false,
      pinnedAt: null, editedAt: null, deletedAt: now,
    },
  });
  await tx.communityPost.updateMany({
    where: { authorId: id }, data: { text: '', payload: {}, removedAt: now },
  });
  await tx.communityComment.deleteMany({ where: { authorId: id } });
  await tx.outboxEvent.deleteMany({ where: { aggregateId: id, receipt: null } });
  await tx.user.update({ where: { id }, data: { state: 'DELETED', restrictedFeatures: [] } });
}

export async function processPrivacyErasure(
  db: DB, store: Store, cache: Cache, now = new Date(), forRequestId: string | null = null,
) {
  if (process.env.NODE_ENV === 'production') return false;
  return db.$transaction(async (tx) => {
    const [request] = await tx.$queryRaw<{ id: string; userId: string }[]>`
      SELECT r.id, r.user_id AS "userId" FROM account_deletion_requests r
      JOIN users u ON u.id = r.user_id
      WHERE r.erased_at IS NULL AND r.erase_at <= ${now} AND u.state = 'DELETION_PENDING'
        AND (${forRequestId}::uuid IS NULL OR r.id = ${forRequestId}::uuid)
      ORDER BY r.erase_at, r.id LIMIT 1 FOR UPDATE OF r, u SKIP LOCKED
    `;
    if (!request) return false;
    const { userId } = request;
    if (!(await eraseMedia(tx, store, userId, now))) return false;
    const removed = await cache.multi().del('presence:user:' + userId).zrem('presence:expiry', userId).exec();
    if (!removed || removed.some(([error]) => error)) throw Error('UNAVAILABLE');
    await eraseAccountData(tx, userId, now);
    await tx.accountDeletionRequest.update({ where: { id: request.id }, data: { erasedAt: now } });
    return true;
  }, { timeout: 60000 });
}

export function startPrivacyErasure(db: DB, url: string) {
  if (process.env.NODE_ENV === 'production') return;
  const cache = new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 5000 });
  cache.on('error', () => log('worker_failed'));
  let running: Promise<unknown> | undefined;
  const timer = setInterval(() => {
    running ??= Promise.resolve().then(() => processPrivacyErasure(db, storage(), cache))
      .catch(() => log('worker_failed')).finally(() => { running = undefined; });
  }, 10000);
  return {
    async close() {
      clearInterval(timer);
      await running;
      cache.disconnect();
    },
  };
}

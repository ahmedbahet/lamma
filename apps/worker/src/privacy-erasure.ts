import { Redis } from 'ioredis';
import type { database, Transaction } from '@lamma/database';
import { registerDeletion } from '@lamma/database';
import { mediaLimits } from '@lamma/config/media-limits';
import { storage } from '@lamma/config/storage';
import { log } from '@lamma/observability';
import { events } from '@lamma/event-contracts';
import { minimizeDevelopmentBilling } from '@lamma/api/payments';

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
      now.getTime() - updatedAt.getTime() <= (mediaLimits.uploadGrantSeconds + 1) * 1000))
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
  await tx.feedPreference.deleteMany({ where: userId });
  await tx.activityHide.deleteMany({ where: userId });
  await tx.activityFeedback.deleteMany({ where: userId });
  await tx.activityComment.deleteMany({ where: userId });
  await tx.activityEvent.deleteMany({ where: { actorId: id } });
  await tx.pushSubscription.deleteMany({ where: userId });
  await tx.notificationPreference.deleteMany({ where: userId });
  await tx.notification.deleteMany({ where: { OR: [userId, { actorId: id }] } });
  await tx.userEvent.deleteMany({ where: userId });
  await tx.dataExportRequest.deleteMany({ where: userId });
  await tx.riskSignal.deleteMany({ where: { OR: [{ subjectId: id }, { lowUserId: id }, { highUserId: id }] } });
  await tx.timedFeatureRestriction.deleteMany({ where: userId });
  await tx.ageAssuranceRecord.deleteMany({ where: userId });
  await tx.datingProfile.deleteMany({ where: userId });
  await tx.datingEnrollment.deleteMany({ where: userId });
  await tx.datingInteractionIntent.deleteMany({ where: { actorId: id } });
  await tx.datingInteraction.deleteMany({ where: { OR: [{ actorId: id }, { targetId: id }] } });
  await tx.secretCrushIntent.deleteMany({ where: { actorId: id } });
  await tx.secretCrush.deleteMany({ where: { OR: [{ actorId: id }, { targetId: id }] } });
  await tx.datingMatchNotice.deleteMany({ where: userId });
  await tx.compatibilityAnswer.deleteMany({ where: userId });
  await tx.blindDateParticipant.deleteMany({ where: userId });
  await tx.userBlock.deleteMany({ where: { OR: [{ ownerId: id }, { targetId: id }] } });
  await tx.userMute.deleteMany({ where: { OR: [{ ownerId: id }, { targetId: id }] } });
  await tx.friendship.deleteMany({ where: { OR: [{ lowId: id }, { highId: id }] } });
  await tx.friendRequest.deleteMany({ where: { OR: [{ senderId: id }, { recipientId: id }] } });
  await tx.closeFriend.deleteMany({ where: { OR: [{ ownerId: id }, { friendId: id }] } });
  await tx.storyView.deleteMany({ where: userId });
  await tx.storyReaction.deleteMany({ where: userId });
  await tx.storyPollVote.deleteMany({ where: userId });
  await tx.storyPublication.deleteMany({ where: { ownerId: id } });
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
  await tx.communityReaction.deleteMany({ where: userId });
  await tx.communityVote.deleteMany({ where: userId });
  await tx.supportTicket.deleteMany({ where: { ownerId: id } });
  await tx.supportTicketMessage.updateMany({ where: { authorId: id }, data: { authorId: null } });
  await tx.appeal.deleteMany({ where: { appellantId: id } });
  await tx.moderationDecision.updateMany({ where: { subjectUserId: id }, data: { subjectUserId: null } });
  await tx.safetyReport.deleteMany({ where: { reporterId: id } });
  await tx.directSafetyReport.deleteMany({ where: { reporterId: id } });
  await tx.outboxEvent.deleteMany({
    where: { receipt: null, OR: [
      { aggregateId: id },
      {
        publishedAt: null,
        eventType: { in: [events.chatChanged, events.notificationRequested] },
        payload: { path: ['actorId'], equals: id },
      },
    ] },
  });
  await tx.user.update({ where: { id }, data: { state: 'DELETED', restrictedFeatures: [] } });
}

export async function clearDeletionPresence(cache: Cache, userId: string) {
  const removed = await cache.multi().del('presence:user:' + userId).zrem('presence:expiry', userId).exec();
  if (!removed || removed.some(([error]) => error)) throw Error('UNAVAILABLE');
}

// Restore runs offline and must drain every batch before it can reopen. Normal polling
// still processes at most one batch and never bypasses processing or upload deadlines.
export async function eraseDeletionBatch(
  tx: Transaction, store: Store, cache: Cache, request: { id: string; userId: string },
  now: Date, completedAt = now,
) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  const { userId } = request;
  const due = await tx.accountDeletionRequest.findFirst({
    where: { id: request.id, userId, erasedAt: null, eraseAt: { lte: now }, user: { state: 'DELETION_PENDING' } },
    select: { id: true },
  });
  if (!due) throw Error('NOT_DUE');
  if (await tx.paymentAttempt.count({ where: { order: { userId }, provider: { not: 'mock' } } }))
    throw Error('DENIED');
  if (!(await eraseMedia(tx, store, userId, now))) return false;
  await minimizeDevelopmentBilling(tx, userId);
  await clearDeletionPresence(cache, userId);
  await eraseAccountData(tx, userId, now);
  await tx.accountDeletionRequest.update({ where: { id: request.id }, data: { erasedAt: completedAt } });
  return true;
}

export async function processPrivacyErasure(
  db: DB, store: Store, cache: Cache, now = new Date(), forRequestId: string | null = null,
) {
  if (process.env.NODE_ENV === 'production') return false;
  const expiredUpload = new Date(now.getTime() - (mediaLimits.uploadGrantSeconds + 1) * 1000);
  return db.$transaction(async (tx) => {
    const [request] = await tx.$queryRaw<{ id: string; userId: string }[]>`
      SELECT r.id, r.user_id AS "userId" FROM account_deletion_requests r
      JOIN users u ON u.id = r.user_id
      WHERE r.erased_at IS NULL AND r.erase_at <= ${now} AND u.state = 'DELETION_PENDING'
        AND (${forRequestId}::uuid IS NULL OR r.id = ${forRequestId}::uuid)
        AND NOT EXISTS (
          SELECT 1 FROM media_assets a WHERE a.owner_id = r.user_id
            AND (a.state = 'PROCESSING' OR a.updated_at >= ${expiredUpload})
        )
      ORDER BY r.erase_at, r.id LIMIT 1 FOR UPDATE OF r, u SKIP LOCKED
    `;
    if (!request) return false;
    if (!(await eraseDeletionBatch(tx, store, cache, request, now))) return false;
    await registerDeletion(tx, request.id);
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

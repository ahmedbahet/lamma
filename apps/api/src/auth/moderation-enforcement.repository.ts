import type { database, Transaction } from '@lamma/database';
import { mayUseFeature } from '@lamma/permissions';
import { disconnectAccountCalls } from '../calls/calls.repository';
import { disconnectAccountRooms } from '../social-rooms/social-rooms.repository';

export async function enforceAccount(
  tx: Transaction, userId: string, outcome: 'RESTRICT' | 'SUSPEND' | 'REMOVE_ACCOUNT',
  features: readonly string[], now: Date,
  expiresAt?: Date,
) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
  const account = await tx.user.findUnique({
    where: { id: userId }, select: { state: true, restrictedFeatures: true },
  });
  if (!account || !['ACTIVE', 'RESTRICTED', 'SUSPENDED'].includes(account.state))
    throw Error('CONFLICT');

  const restricting = outcome === 'RESTRICT';
  if (restricting && (account.state === 'SUSPENDED' || features.length === 0))
    throw Error('CONFLICT');
  if (restricting) {
    if (!expiresAt || expiresAt <= now) throw Error('INVALID_INPUT');
    const managed = await tx.timedFeatureRestriction.findMany({ where: { userId } });
    for (const feature of features) {
      const current = managed.find((restriction) => restriction.feature === feature);
      if (current && current.expiresAt >= expiresAt) continue;
      if (!current && account.restrictedFeatures.includes(feature)) continue;
      await tx.timedFeatureRestriction.upsert({
        where: { userId_feature: { userId, feature } },
        create: { userId, feature, expiresAt },
        update: { expiresAt },
      });
    }
  }
  const next = {
    state: restricting ? 'RESTRICTED' as const : 'SUSPENDED' as const,
    restrictedFeatures: restricting ? [...new Set([...account.restrictedFeatures, ...features])] : account.restrictedFeatures,
  };
  await tx.user.update({ where: { id: userId }, data: next });
  if (!restricting) {
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  }
  if (!mayUseFeature(next, 'calls')) await disconnectAccountCalls(tx, userId, now);
  const roomsAllowed = mayUseFeature(next, 'voice_rooms');
  if (!roomsAllowed || !mayUseFeature(next, 'dating'))
    await disconnectAccountRooms(tx, userId, now, roomsAllowed);
}

export async function overturnAccountPenalty(tx: Transaction, userId: string, decisionId: string, now: Date) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
  const account = await tx.user.findUnique({
    where: { id: userId }, select: { state: true, restrictedFeatures: true },
  });
  if (account?.state !== 'SUSPENDED') throw Error('CONFLICT');
  const reversed = await tx.enforcementAction.updateMany({
    where: { id: decisionId, reversedAt: null, action: { in: ['SUSPEND', 'REMOVE_ACCOUNT'] } },
    data: { reversedAt: now },
  });
  if (!reversed.count) throw Error('CONFLICT');
  const other = await tx.enforcementAction.findFirst({
    where: {
      reversedAt: null, action: { in: ['SUSPEND', 'REMOVE_ACCOUNT'] }, decision: { subjectUserId: userId },
    },
    select: { id: true },
  });
  if (other) return;
  const expired = await tx.timedFeatureRestriction.findMany({
    where: { userId, expiresAt: { lte: now } }, select: { feature: true },
  });
  const features = account.restrictedFeatures.filter((feature) => !expired.some((row) => row.feature === feature));
  await tx.timedFeatureRestriction.deleteMany({ where: { userId, expiresAt: { lte: now } } });
  await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.user.update({
    where: { id: userId },
    data: { state: features.length ? 'RESTRICTED' : 'ACTIVE', restrictedFeatures: features },
  });
}

export async function releaseTimedRestrictions(
  db: ReturnType<typeof database>, now = new Date(), forUserId?: string,
) {
  const candidates = await db.timedFeatureRestriction.findMany({
    where: { userId: forUserId, expiresAt: { lte: now } },
    orderBy: { expiresAt: 'asc' },
    take: 25,
    select: { userId: true },
  });
  for (const userId of new Set(candidates.map((row) => row.userId))) {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      const account = await tx.user.findUnique({
        where: { id: userId }, select: { state: true, restrictedFeatures: true },
      });
      if (!account) return;
      const due = await tx.timedFeatureRestriction.findMany({
        where: { userId, expiresAt: { lte: now } }, select: { feature: true },
      });
      if (!due.length) return;
      await tx.timedFeatureRestriction.deleteMany({ where: { userId, expiresAt: { lte: now } } });
      if (account.state !== 'RESTRICTED' && account.state !== 'SUSPENDED') return;
      const features = account.restrictedFeatures.filter((feature) => !due.some((row) => row.feature === feature));
      await tx.user.update({
        where: { id: userId },
        data: {
          state: account.state === 'SUSPENDED' ? account.state : features.length ? 'RESTRICTED' : 'ACTIVE',
          restrictedFeatures: features,
        },
      });
    });
  }
}

import type { Transaction } from '@lamma/database';
import { mayUseFeature } from '@lamma/permissions';
import { disconnectAccountCalls } from '../calls/calls.repository';
import { disconnectAccountRooms } from '../social-rooms/social-rooms.repository';

export async function enforceAccount(
  tx: Transaction, userId: string, outcome: 'RESTRICT' | 'SUSPEND' | 'REMOVE_ACCOUNT',
  features: readonly string[], now: Date,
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
  const next = {
    state: restricting ? 'RESTRICTED' as const : 'SUSPENDED' as const,
    restrictedFeatures: restricting ? [...new Set([...account.restrictedFeatures, ...features])] : [],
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

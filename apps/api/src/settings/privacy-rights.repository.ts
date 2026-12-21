import type { database, Transaction } from '@lamma/database';
import { registerDeletion } from '@lamma/database';
import { randomUUIDv7 } from 'node:crypto';
import { disconnectAccountCalls } from '../calls/calls.repository';
import { disconnectAccountRooms } from '../social-rooms/social-rooms.repository';
import { PasswordService } from '../auth/password.service';
import { changeRenewal } from '../payments/subscriptions.repository';

type DB = ReturnType<typeof database>;
const exportLifetime = 24 * 60 * 60 * 1000;
const passwords = new PasswordService();

export async function requireReauthentication(
  db: DB, userId: string, sessionId: string, password: string, write: (tx: Transaction) => Promise<void>,
) {
  const credential = await db.passwordCredential.findUnique({ where: { userId }, select: { hash: true } });
  if (!(await passwords.matches(password, credential?.hash)) || !credential) throw Error('DENIED');
  await db.$transaction(async (tx) => {
    const active = await tx.$queryRaw<{ id: string }[]>`
      SELECT u.id FROM users u
      JOIN sessions s ON s.user_id = u.id
      JOIN password_credentials p ON p.user_id = u.id
      WHERE u.id = ${userId}::uuid AND u.state IN ('ACTIVE', 'RESTRICTED')
        AND s.id = ${sessionId}::uuid AND s.revoked_at IS NULL AND s.expires_at > NOW()
        AND p.hash = ${credential.hash}
      FOR NO KEY UPDATE OF u, s, p
    `;
    if (active.length !== 1) throw Error('DENIED');
    await write(tx);
  });
}

export async function queueDataExport(tx: Transaction, userId: string, sessionId: string, now = new Date()) {
  const development = process.env.NODE_ENV !== 'production';
  await tx.dataExportRequest.deleteMany({
    where: { userId, OR: [
      { expiresAt: { lte: now } },
      ...(development ? [{ sessionId: null }, { sessionId: { not: sessionId } }] : []),
    ] },
  });
  await tx.dataExportRequest.createMany({
    data: [{ userId, sessionId: development ? sessionId : null,
      expiresAt: new Date(now.getTime() + (development ? 600_000 : exportLifetime)) }],
    skipDuplicates: true,
  });
}

export async function myDataExport(db: Transaction, userId: string, sessionId: string) {
  const row = await db.dataExportRequest.findFirst({
    where: { userId, sessionId: process.env.NODE_ENV === 'production' ? null : sessionId,
      expiresAt: { gt: new Date() }, user: { state: { in: ['ACTIVE', 'RESTRICTED'] } } },
    select: { snapshot: true, expiresAt: true },
  });
  return row ? { ...row, status: row.snapshot === null ? 'pending' : 'ready', expiresAt: row.expiresAt.toISOString() } : null;
}

export async function beginAccountDeletion(tx: Transaction, userId: string, now = new Date()) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  const requestId = randomUUIDv7();
  await tx.$executeRaw`
    INSERT INTO account_deletion_requests (id, user_id, requested_at, erase_at)
    VALUES (
      ${requestId}::uuid, ${userId}::uuid, ${now},
      ((${now}::timestamptz AT TIME ZONE 'UTC') + INTERVAL '6 months') AT TIME ZONE 'UTC'
    )
  `;
  await registerDeletion(tx, requestId);
  await restrictForDeletion(tx, userId, requestId, now);
}

export async function restrictForDeletion(tx: Transaction, userId: string, requestId: string, now: Date) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  await tx.user.update({ where: { id: userId }, data: { state: 'DELETION_PENDING', restrictedFeatures: [] } });
  await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  const subscription = await tx.subscription.findUnique({ where: { userId }, select: { canceledAt: true } });
  if (subscription && !subscription.canceledAt) await changeRenewal(tx, userId, { enabled: false, requestId });
  await tx.dataExportRequest.deleteMany({ where: { userId } });
  await disconnectAccountCalls(tx, userId, now);
  await disconnectAccountRooms(tx, userId, now, false);
}

export async function expediteAccountDeletion(
  tx: Transaction, requestId: string, adminId: string, sessionId: string, now = new Date(),
) {
  const grant = await tx.moderationReviewGrant.findFirst({
    where: {
      sessionId, role: 'admin', mfaAt: { gte: new Date(now.getTime() - 600000), lte: now },
      session: { userId: adminId, revokedAt: null, expiresAt: { gt: now }, user: { state: 'ACTIVE' } },
    },
    select: { sessionId: true },
  });
  if (!grant) throw Error('DENIED');
  const request = await tx.accountDeletionRequest.findUnique({ where: { id: requestId }, select: { id: true } });
  if (!request) throw Error('NOT_FOUND');
  const expedited = await tx.accountDeletionRequest.updateMany({
    where: { id: requestId, erasedAt: null, eraseAt: { gt: now }, user: { state: 'DELETION_PENDING' } },
    data: { eraseAt: now, expeditedAt: now, expeditedBy: adminId },
  });
  if (expedited.count) {
    await registerDeletion(tx, requestId);
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'privacy.erasure_expedited', resourceId: requestId, occurredAt: now },
    });
  }
}

export async function acceptPublishedPolicy(tx: Transaction, userId: string, document: string, version: string) {
  const active = await tx.$queryRaw<{ document: string }[]>`
    SELECT document FROM policy_versions
    WHERE document = ${document} AND version = ${version} AND active FOR SHARE
  `;
  if (active.length !== 1) throw Error('NOT_FOUND');
  await tx.policyAcceptance.createMany({ data: [{ userId, document, version }], skipDuplicates: true });
}

import type { database, Transaction } from '@lamma/database';
import { disconnectAccountCalls } from '../calls/calls.repository';
import { disconnectAccountRooms } from '../social-rooms/social-rooms.repository';
import { PasswordService } from '../auth/password.service';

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

export async function queueDataExport(tx: Transaction, userId: string, now = new Date()) {
  await tx.dataExportRequest.deleteMany({ where: { userId, expiresAt: { lte: now } } });
  await tx.dataExportRequest.createMany({
    data: [{ userId, expiresAt: new Date(now.getTime() + exportLifetime) }],
    skipDuplicates: true,
  });
}

export async function myDataExport(db: DB, userId: string) {
  const row = await db.dataExportRequest.findFirst({
    where: { userId, expiresAt: { gt: new Date() }, user: { state: { in: ['ACTIVE', 'RESTRICTED'] } } },
    select: { snapshot: true, expiresAt: true },
  });
  return row ? { ...row, status: row.snapshot === null ? 'pending' : 'ready', expiresAt: row.expiresAt.toISOString() } : null;
}

export async function beginAccountDeletion(tx: Transaction, userId: string, now = new Date()) {
  await tx.accountDeletionRequest.create({ data: { userId } });
  await tx.user.update({ where: { id: userId }, data: { state: 'DELETION_PENDING', restrictedFeatures: [] } });
  await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.dataExportRequest.deleteMany({ where: { userId } });
  await disconnectAccountCalls(tx, userId, now);
  await disconnectAccountRooms(tx, userId, now, false);
}

export async function acceptPublishedPolicy(tx: Transaction, userId: string, document: string, version: string) {
  const active = await tx.$queryRaw<{ document: string }[]>`
    SELECT document FROM policy_versions
    WHERE document = ${document} AND version = ${version} AND active FOR SHARE
  `;
  if (active.length !== 1) throw Error('NOT_FOUND');
  await tx.policyAcceptance.createMany({ data: [{ userId, document, version }], skipDuplicates: true });
}

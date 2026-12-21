import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import type { database } from '@lamma/database';
import { staffRoles } from '@lamma/permissions';
type DB = ReturnType<typeof database>;
export const fingerprint = (s: string) => createHash('sha256').update(s).digest('hex');
export const origin = () => new URL(process.env.ADMIN_URL!).origin;
export function totpMatches(key: Buffer, step: bigint, code: string) {
  if (key.length < 20 || !/^\d{6}$/.test(code)) return false;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(step);
  const mac = createHmac('sha1', key).update(buf).digest();
  const value = (mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1000000;
  return timingSafeEqual(Buffer.from(code), Buffer.from(String(value).padStart(6, '0')));
}
export async function begin(db: DB) {
  const challenge = randomBytes(32).toString('base64url');
  await db.$transaction([
    db.staffChallenge.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
    db.staffSession.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
    db.staffChallenge.create({ data: { challenge, expiresAt: new Date(Date.now() + 90000) } }),
  ]);
  return { challenge };
}
export async function signIn(
  db: DB,
  challenge: string,
  code: string,
  credential: AuthenticationResponseJSON,
) {
  const used = await db.staffChallenge.deleteMany({
    where: { challenge, expiresAt: { gt: new Date() } },
  });
  if (!used.count) throw Error('DENIED');
  const staff = await db.staffAccount.findUnique({ where: { credentialId: credential.id } });
  if (!staff?.enabled || !staffRoles.some((role) => role === staff.role)) throw Error('DENIED');
  const step = BigInt(Math.floor(Date.now() / 30000));
  const verified = await verifyAuthenticationResponse({
    response: credential,
    expectedOrigin: origin(),
    expectedRPID: new URL(origin()).hostname,
    expectedChallenge: challenge,
    requireUserVerification: true,
    credential: {
      id: staff.credentialId,
      publicKey: staff.publicKey,
      counter: Number(staff.counter),
    },
  }).catch(() => null);
  const seed = JSON.parse(process.env.STAFF_TOTP_KEYS || '{}')[staff.id];
  if (
    !verified?.verified ||
    typeof seed !== 'string' ||
    !totpMatches(Buffer.from(seed, 'base64'), step, code)
  )
    throw Error('DENIED');
  const token = randomBytes(32).toString('base64url');
  await db.$transaction(async (tx) => {
    const changed = await tx.staffAccount.updateMany({
      where: {
        id: staff.id,
        enabled: true,
        counter: staff.counter,
        role: staff.role,
        credentialId: credential.id,
        lastStep: { lt: step },
      },
      data: { lastStep: step, counter: verified.authenticationInfo.newCounter },
    });
    if (!changed.count) throw Error('DENIED');
    await tx.staffSession.create({
      data: {
        staffId: staff.id,
        hash: fingerprint(token),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    await tx.auditLog.create({
      data: { actorId: staff.id, resourceId: staff.id, action: 'staff.login' },
    });
  });
  return token;
}

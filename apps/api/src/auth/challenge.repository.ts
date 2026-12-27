import { openPhone, phoneIndex, protectPhone } from './phone';
import { randomUUIDv7 } from 'node:crypto';
import type { database, Transaction, VerificationPurpose } from '@lamma/database';
import { ownsResource } from '@lamma/permissions';
import type { Incoming } from '@lamma/auth-gateway';

export class ChallengeRepository {
  constructor(readonly db: ReturnType<typeof database>) {}
  issue(sessionId: string, purpose: VerificationPurpose, target: string, codeHash: string) {
    const createdAt = new Date();
    const protectedTarget = purpose.startsWith('email') ? null : protectPhone(target, sessionId + ':' + purpose);
    const values = {
      target: protectedTarget?.value ?? target,
      phoneCipher: protectedTarget?.phoneCipher ?? null,
      codeHash,
      createdAt,
      expiresAt: new Date(+createdAt + 300000),
      verifiedAt: null,
      consumedAt: null,
    };
    return this.db.verificationChallenge.upsert({
      where: { sessionId_purpose: { sessionId, purpose } },
      create: { sessionId, purpose, ...values },
      update: { ...values, id: randomUUIDv7() },
      select: { id: true, expiresAt: true },
    });
  }
  async receive({ provider, messageId, sender, purpose }: Incoming, codeHash: string) {
    return this.db.$transaction(async (tx) => {
      const receipt = await tx.webhookReceipt.createMany({
        data: [{ provider, messageId }],
        skipDuplicates: true,
      });
      if (!receipt.count) return false;
      const now = new Date();
      const update = await tx.verificationChallenge.updateMany({
        where: {
          codeHash,
          target: phoneIndex(sender),
          purpose,
          expiresAt: { gt: now },
          consumedAt: null,
          verifiedAt: null,
          session: { revokedAt: null, expiresAt: { gt: now } },
        },
        data: { verifiedAt: now },
      });
      return update.count === 1;
    });
  }
  async status(sessionId: string, id: string, purpose: VerificationPurpose) {
    const found = await this.db.verificationChallenge.findFirst({
      where: {
        id,
        purpose,
        sessionId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        session: { revokedAt: null, expiresAt: { gt: new Date() } },
      },
      select: { sessionId: true, verifiedAt: true, phoneCipher: true, target: true },
    });
    return found && ownsResource(sessionId, found.sessionId) ? {sessionId, verifiedAt: found.verifiedAt, target: purpose.startsWith('email') ? found.target : openPhone(found.target, found.phoneCipher, sessionId + ':' + purpose)} : null;
  }
  async consume(tx: Transaction, sessionId: string, id: string, purpose: VerificationPurpose) {
    const now = new Date();
    const [claimed] = await tx.verificationChallenge.updateManyAndReturn({
      where: {
        id,
        sessionId,
        purpose,
        verifiedAt: { not: null },
        consumedAt: null,
        expiresAt: { gt: now },
        session: { revokedAt: null, expiresAt: { gt: now } },
      },
      data: { consumedAt: now },
      select: { phoneCipher: true, target: true, sessionId: true },
    });
    if (!claimed || !ownsResource(sessionId, claimed.sessionId)) throw Error('VERIFICATION_FAILED');
    return purpose.startsWith('email') ? claimed.target : openPhone(claimed.target, claimed.phoneCipher, sessionId + ':' + purpose);
  }
}

import type { Session, Transaction } from '@lamma/database';
import type { AuthRepository } from './auth.repository';
import { requireActor } from './auth.policy';
export class PasskeyRepository {
  constructor(readonly auth: AuthRepository) {}
  owner(s: Session) {
    return this.auth.db.user.findUniqueOrThrow({
      where: { id: requireActor(s) },
      include: { profile: true, password: true, passkeys: true },
    });
  }
  key(credentialId: string) {
    return this.auth.db.passkey.findUniqueOrThrow({
      where: { credentialId, user: { state: { in: ['ACTIVE', 'RESTRICTED'] } } },
    });
  }
  async save(s: Session, hash: string) {
    await this.auth.db.session.update({
      where: { id: s.id, revokedAt: null },
      data: { webauthnHash: hash, webauthnUntil: new Date(Date.now() + 300000) },
    });
  }
  private async claim(tx: Transaction, s: Session) {
    const updated = await tx.session.updateMany({
      where: {
        id: s.id,
        revokedAt: null,
        webauthnHash: s.webauthnHash,
        webauthnUntil: { gt: new Date() },
      },
      data: { webauthnHash: null, webauthnUntil: null },
    });
    if (!updated.count) throw Error('VERIFICATION_FAILED');
  }
  enroll(
    s: Session,
    key: { id: string; publicKey: Uint8Array; counter: number; transports?: string[] },
  ) {
    const userId = requireActor(s);
    return this.auth.db.$transaction(async (tx) => {
      await this.claim(tx, s);
      await tx.passkey.create({
        data: {
          userId,
          credentialId: key.id,
          publicKey: Uint8Array.from(key.publicKey),
          counter: BigInt(key.counter),
          transports: key.transports ?? [],
        },
      });
      return this.auth.rotate(tx, s, userId);
    });
  }
  signIn(s: Session, key: { id: string; userId: string; counter: bigint }, next: number) {
    return this.auth.db.$transaction(async (tx) => {
      await this.claim(tx, s);
      await tx.passkey.update({
        where: {
          id: key.id,
          counter: key.counter,
          user: { state: { in: ['ACTIVE', 'RESTRICTED'] } },
        },
        data: { counter: BigInt(next) },
      });
      return this.auth.rotate(tx, s, key.userId);
    });
  }
}

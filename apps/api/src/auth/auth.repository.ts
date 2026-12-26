import { phoneIndex, protectPhone } from './phone';
import { database, type Session, type Transaction } from '@lamma/database';
import type { PasswordService } from './password.service';
import { events } from '@lamma/event-contracts';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { usernameKey, type AuthInput } from '@lamma/validation';
import { ChallengeRepository } from './challenge.repository';
import { digest } from './challenge.service';
import { recordLogin } from './events';
import { requireActor, requireOwner } from './auth.policy';
import { registrationState, transition } from './account.policy';
import type { AccountState } from '@lamma/database';

export class AuthRepository extends ChallengeRepository {
  constructor() {
    super(database());
  }
  async login(s: Session, userId: string, hash: string) {
    return this.db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT user_id AS id FROM password_credentials WHERE user_id=${userId}::uuid AND hash=${hash} FOR UPDATE`;
      if (!row) throw Error('AUTH_FAILED');
      return this.rotate(tx, s, userId);
    });
  }
  async complete(
    s: Session,
    id: string,
    purpose: 'login' | 'phone_change',
    password: string | undefined,
    passwords: PasswordService,
  ) {
    return this.db.$transaction(async (tx) => {
      const phone = await this.consume(tx, s.id, id, purpose);
      if (purpose === 'login') {
        const identity = await this.identity(tx, phone);
        if (!identity) return null;
        const trusted = await tx.session.findFirst({
          where: { userId: identity.userId, deviceHash: s.deviceHash },
        });
        if (
          !trusted &&
          !(password && (await passwords.matches(password, identity.user.password?.hash)))
        )
          return null;
        return this.rotate(tx, s, identity.userId);
      }
      const userId = requireActor(s);
      const credential = await tx.passwordCredential.findUniqueOrThrow({ where: { userId } });
      if (!password || !(await passwords.matches(password, credential.hash)))
        throw Error('AUTH_FAILED');
      await tx.authIdentity.update({
        where: { userId_kind: { userId, kind: 'phone' } },
        data: { ...protectPhone(phone), verifiedAt: new Date() },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: s.id }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return this.rotate(tx, s, userId);
    });
  }
  // Called only after the initiating module authorizes a privilege change.
  async changeState(s: Session, to: AccountState, restrictedFeatures: string[] = []) {
    const userId = requireActor(s);
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const state = transition(user.state, to);
      if (state === 'RESTRICTED' && !restrictedFeatures.length) throw Error('INVALID_INPUT');
      await tx.user.update({
        where: { id: userId, state: user.state },
        data: { state, restrictedFeatures: state === 'RESTRICTED' ? restrictedFeatures : [] },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: s.id }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (['ACTIVE', 'RESTRICTED'].includes(state)) return this.rotate(tx, s, userId);
      await tx.session.update({
        where: { id: s.id, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return null;
    });
  }
  async onModuleDestroy() {
    await this.db.$disconnect();
  }
  active(token: string) {
    return this.db.session.findFirst({
      where: {
        tokenHash: digest(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        OR: [{ userId: null }, { user: { state: { in: ['ACTIVE', 'RESTRICTED'] } } }],
      },
    });
  }
  async create(tx: Transaction, deviceHash: string, userId: string | null = null) {
    const token = randomBytes(32).toString('base64url');
    const session = await tx.session.create({
      data: {
        userId,
        deviceHash,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + (userId ? 2592000000 : 1800000)),
      },
    });
    return { token, session };
  }
  async rotate(tx: Transaction, session: Session, userId: string) {
    const updated = await tx.session.updateMany({
      where: { id: session.id, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (!updated.count) throw Error('DENIED');
    const created = await this.create(tx, session.deviceHash, userId);
    if (session.userId !== userId) await recordLogin(tx, created.session);
    return created;
  }
  identity(tx: Transaction, value: string) {
    return tx.authIdentity.findFirst({
      where: {
        value: phoneIndex(value),
        kind: 'phone',
        verifiedAt: { not: null },
        user: { state: { in: ['ACTIVE', 'RESTRICTED'] } },
      },
      include: { user: { include: { password: true } } },
    });
  }
  async register(s: Session, input: AuthInput<'register'>, hash: string) {
    return this.db.$transaction(async (tx) => {
      const phone = await this.consume(tx, s.id, input.id, 'register');
      const user = await tx.user.create({
        data: {
          state: registrationState(),
          identities: {
            create: [
              { kind: 'phone', ...protectPhone(phone), verifiedAt: new Date() },
              { kind: 'email', value: input.email.toLowerCase() },
            ],
          },
          profile: {
            create: {
              privateName: input.privateName,
              displayName: input.displayName,
              birthDate: new Date(input.birthDate),
              username: input.username,
              normalizedUsername: usernameKey(input.username),
            },
          },
          password: { create: { hash } },
          consents: {
            create: (['terms', 'privacy', 'marketing'] as const).map((kind) => ({
              kind,
              version: '1',
              accepted: input[kind],
            })),
          },
        },
      });
      const rotated = await this.rotate(tx, s, user.id);
      if (await tx.gameGuest.findUnique({ where: { id: s.id } }))
        await tx.outboxEvent.create({
          data: {
            aggregateId: user.id,
            eventType: events.registered,
            schemaVersion: 1,
            correlationId: randomUUIDv7(),
            payload: { sessionId: s.id },
          },
        });
      return rotated;
    });
  }
  async rename(s: Session, input: AuthInput<'username'>, passwords: PasswordService) {
    const userId = requireActor(s);
    const current = await this.db.passwordCredential.findUniqueOrThrow({ where: { userId } });
    if (!(await passwords.matches(input.password, current.hash))) throw Error('AUTH_FAILED');
    const changed = await this.db.userProfile.updateMany({
      where: {
        userId,
        user: {
          password: { hash: current.hash },
          sessions: { some: { id: s.id, revokedAt: null, expiresAt: { gt: new Date() } } },
        },
        OR: [
          { usernameChangedAt: null },
          { usernameChangedAt: { lte: new Date(Date.now() - 30 * 86400000) } },
        ],
      },
      data: {
        username: input.username,
        normalizedUsername: usernameKey(input.username),
        usernameChangedAt: new Date(),
      },
    });
    if (!changed.count) throw Error('USERNAME_UNAVAILABLE');
  }
  async sessions(s: Session, { cursor, limit = 25 }: AuthInput<'sessions'>) {
    const rows = await this.db.session.findMany({
      where: {
        userId: requireActor(s),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: limit + 1,
      select: { id: true, createdAt: true, expiresAt: true },
    });
    return {
      items: rows.slice(0, limit).map((row) => ({
        id: row.id,
        current: row.id === s.id,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
      })),
      nextCursor: rows.length > limit ? rows[limit - 1]!.id : null,
    };
  }
  async revoke(s: Session, id?: string) {
    const userId = requireActor(s);
    if (id) {
      const target = await this.db.session.findUnique({ where: { id } });
      requireOwner(userId, target?.userId ?? null);
    }
    await this.db.session.updateMany({
      where: { userId, id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  async recover(s: Session, id: string, hash: string) {
    await this.db.$transaction(async (tx) => {
      const phone = await this.consume(tx, s.id, id, 'recovery');
      const identity = await this.identity(tx, phone);
      if (!identity) return;
      const { userId } = identity;
      const known = await tx.session.findFirst({
        where: { userId, deviceHash: s.deviceHash, expiresAt: { gt: new Date() } },
      });
      if (!known) return;
      await tx.passwordCredential.update({ where: { userId }, data: { hash } });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
  async email(s: Session, code: string) {
    const userId = requireActor(s);
    const identity = await this.db.authIdentity.findUniqueOrThrow({
      where: { userId_kind: { userId, kind: 'email' } },
    });
    return this.issue(s.id, 'email', identity.value, digest(code));
  }
  async verifyEmail(s: Session, code: string) {
    const userId = requireActor(s);
    await this.db.$transaction(async (tx) => {
      const [row] = await tx.verificationChallenge.updateManyAndReturn({
        where: {
          sessionId: s.id,
          purpose: 'email',
          codeHash: digest(code),
          expiresAt: { gt: new Date() },
          consumedAt: null,
        },
        data: { consumedAt: new Date(), verifiedAt: new Date() },
      });
      if (!row) throw Error('VERIFICATION_FAILED');
      const verifiedAt = new Date();
      const updated = await tx.authIdentity.updateMany({
        where: { userId, kind: 'email', value: row.target, verifiedAt: null },
        data: { verifiedAt },
      });
      if (!updated.count) {
        await tx.authIdentity.findUniqueOrThrow({
          where: { userId_kind: { userId, kind: 'email' }, value: row.target },
        });
        return;
      }
      await tx.outboxEvent.create({
        data: {
          eventType: events.onboardingCompleted,
          aggregateId: userId,
          correlationId: row.id,
          schemaVersion: 1,
          payload: {},
          occurredAt: verifiedAt,
        },
      });
    });
  }
  startEmailChange(s: Session, email: string, code: string) {
    requireActor(s);
    return this.issue(s.id, 'email_change', email.toLowerCase(), digest(code));
  }

  async completeEmailChange(s: Session, input: AuthInput<'email/change/complete'>, passwords: PasswordService) {
    const userId = requireActor(s);
    const credential = await this.db.passwordCredential.findUnique({ where: { userId }, select: { hash: true } });
    if (!(await passwords.matches(input.password, credential?.hash)) || !credential)
      throw Error('AUTH_FAILED');
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      const [account] = await tx.$queryRaw<{ id: string }[]>`
        SELECT u.id FROM users u JOIN password_credentials p ON p.user_id = u.id
        WHERE u.id = ${userId}::uuid AND u.state IN ('ACTIVE', 'RESTRICTED')
          AND p.hash = ${credential.hash} FOR UPDATE OF p
      `;
      if (!account) throw Error('AUTH_FAILED');
      const now = new Date();
      const [claimed] = await tx.verificationChallenge.updateManyAndReturn({
        where: {
          id: input.id, purpose: 'email_change', sessionId: s.id, codeHash: digest(input.code),
          consumedAt: null, expiresAt: { gt: now },
          session: { userId, revokedAt: null, expiresAt: { gt: now } },
        },
        data: { consumedAt: now, verifiedAt: now },
        select: { target: true },
      });
      if (!claimed) throw Error('VERIFICATION_FAILED');
      await tx.authIdentity.upsert({
        where: { userId_kind: { userId, kind: 'email' } },
        create: { userId, kind: 'email', value: claimed.target, verifiedAt: now },
        update: { value: claimed.target, verifiedAt: now },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: s.id }, revokedAt: null }, data: { revokedAt: now },
      });
      return this.rotate(tx, s, userId);
    });
  }
}

import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { MockProvider } from '@lamma/auth-gateway';
import type { Session } from '@lamma/database';
import { environment } from '@lamma/config';
import { authRequests, type Operation, type AuthInput } from '@lamma/validation';
import { AuthRepository } from './auth.repository';
import { requireActor } from './auth.policy';
import { ChallengeService } from './challenge.service';
import { PasswordService } from './password.service';
import { RateLimit, RiskService } from './risk.service';
import { PasskeyService } from './passkey.service';
import { RiskRepository } from './risk.repository';
export class AuthPipe {
  transform<K extends Operation>(raw: unknown, key: K) {
    const result = authRequests[key].safeParse(raw);
    if (!result.success) throw Error('INVALID_INPUT');
    return result.data as AuthInput<K>;
  }
}
export class AuthService {
  readonly config = environment('api');
  readonly mock = this.config.VERIFICATION_PROVIDER === 'mock' ? new MockProvider() : null;
  readonly passwords = new PasswordService();
  readonly pipe = new AuthPipe();
  readonly challenges: ChallengeService;
  readonly risk: RiskService;
  constructor(readonly repo: AuthRepository) {
    this.challenges = new ChallengeService(repo);
    this.risk = new RiskService(new RiskRepository(repo.db));
  }
  @RateLimit()
  async run(
    key: Operation,
    raw: unknown,
    s: Session,
    setToken: (token: string) => void,
  ): Promise<unknown> {
    const parse = <K extends Operation>(k: K) => this.pipe.transform(raw, k);
    const ok = { ok: true };
    const repo = this.repo;
    switch (key) {
      case 'verification/start':
      case 'recovery/start': {
        const { phone, purpose } =
          key === 'recovery/start' ? { ...parse(key), purpose: 'recovery' as const } : parse(key);
        if (purpose === 'phone_change') requireActor(s);
        if (!this.mock && !this.config.WHATSAPP_RECIPIENT) throw Error('UNAVAILABLE');
        const challenge = await this.challenges.start(s.id, purpose, phone);
        return {
          ...challenge,
          expiresAt: challenge.expiresAt.toISOString(),
          mock: !!this.mock,
          recipient: this.mock ? null : this.config.WHATSAPP_RECIPIENT,
        };
      }
      case 'verification/status': {
        const { id, purpose } = parse(key);
        const row = await repo.status(s.id, id, purpose);
        return row?.verifiedAt
          ? { status: 'verified', phone: row.target }
          : { status: row ? 'pending' : 'expired' };
      }
      case 'verification/mock': {
        if (!this.mock) throw Error('DENIED');
        const { id, purpose, code } = parse(key);
        const row = await repo.status(s.id, id, purpose);
        if (row)
          await this.mock.receive(
            { provider: 'mock', messageId: randomUUIDv7(), purpose, code, sender: row.target },
            this.challenges.accept,
          );
        return ok;
      }
      case 'verification/complete': {
        const { id, purpose, password } = parse(key);
        if (purpose === 'register' || purpose === 'recovery') {
          if (!(await repo.status(s.id, id, purpose))?.verifiedAt)
            throw Error('VERIFICATION_FAILED');
          return { next: purpose === 'register' ? 'register' : 'reset' };
        }
        const result = await repo.complete(s, id, purpose, password, this.passwords);
        if (!result) return { next: 'login' };
        setToken(result.token);
        return { next: 'home' };
      }
      case 'register': {
        const input = parse(key);
        const result = await repo.register(s, input, await this.passwords.hash(input.password));
        setToken(result.token);
        return ok;
      }
      case 'login': {
        const { phone, password } = parse(key);
        const identity = await repo.identity(repo.db, phone);
        if (!(await this.passwords.matches(password, identity?.user.password?.hash)) || !identity)
          throw Error('AUTH_FAILED');
        const result = await repo.login(s, identity.userId, identity.user.password!.hash);
        setToken(result.token);
        return ok;
      }
      case 'logout':
        await repo.revoke(s, parse(key).all ? undefined : s.id);
        setToken('');
        return ok;
      case 'sessions':
        return repo.sessions(s, parse(key));
      case 'passkeys/options':
        return new PasskeyService(repo, this.config.WEB_URL).options(s, parse(key), this.passwords);
      case 'passkeys/complete': {
        const created = await new PasskeyService(repo, this.config.WEB_URL).complete(s, parse(key));
        setToken(created.token);
        return ok;
      }
      case 'username':
        await repo.rename(s, parse(key), this.passwords);
        return ok;
      case 'sessions/revoke':
        await repo.revoke(s, parse(key).id);
        return ok;
      case 'recovery/complete': {
        const { id, password } = parse(key);
        await repo.recover(s, id, await this.passwords.hash(password));
        return ok;
      }
      case 'email/start': {
        parse(key);
        if (this.config.NODE_ENV === 'production' || this.config.EMAIL_PROVIDER === 'disabled')
          throw Error('UNAVAILABLE');
        const mockCode = randomBytes(16).toString('base64url');
        await repo.email(s, mockCode);
        return { mockCode };
      }
      case 'email/complete':
        await repo.verifyEmail(s, parse(key).code);
        return ok;
      case 'email/change/start': {
        if (this.config.NODE_ENV === 'production' || this.config.EMAIL_PROVIDER === 'disabled')
          throw Error('UNAVAILABLE');
        const { email } = parse(key);
        const mockCode = randomBytes(16).toString('base64url');
        const challenge = await repo.startEmailChange(s, email, mockCode);
        return { id: challenge.id, mockCode };
      }
      case 'email/change/complete': {
        if (this.config.NODE_ENV === 'production' || this.config.EMAIL_PROVIDER === 'disabled')
          throw Error('UNAVAILABLE');
        const changed = await repo.completeEmailChange(s, parse(key), this.passwords);
        setToken(changed.token);
        return ok;
      }
      default:
        throw Error('INVALID_INPUT');
    }
  }
}

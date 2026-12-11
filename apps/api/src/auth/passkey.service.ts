import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import type { Session } from '@lamma/database';
import type { AuthInput } from '@lamma/validation';
import { digest } from './challenge.service';
import type { AuthRepository } from './auth.repository';
import type { PasswordService } from './password.service';
import { PasskeyRepository } from './passkey.repository';
export class PasskeyService {
  readonly repo: PasskeyRepository;
  readonly origin: URL;
  constructor(auth: AuthRepository, url: string) {
    this.repo = new PasskeyRepository(auth);
    this.origin = new URL(url);
  }
  async options(
    s: Session,
    { mode, password }: AuthInput<'passkeys/options'>,
    passwords: PasswordService,
  ) {
    const rpID = this.origin.hostname;
    let options;
    if (mode === 'register') {
      const owner = await this.repo.owner(s);
      if (!password || !owner.profile || !(await passwords.matches(password, owner.password?.hash)))
        throw Error('AUTH_FAILED');
      options = await generateRegistrationOptions({
        rpID,
        rpName: 'Lamma',
        userID: new TextEncoder().encode(owner.id),
        userName: owner.profile.username,
        attestationType: 'none',
        excludeCredentials: owner.passkeys.map((key) => ({ id: key.credentialId })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      });
    } else options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
    await this.repo.save(s, digest(mode + ':' + options.challenge));
    return options;
  }
  async complete(s: Session, { mode, credential }: AuthInput<'passkeys/complete'>) {
    if (!s.webauthnHash || !s.webauthnUntil || s.webauthnUntil <= new Date())
      throw Error('VERIFICATION_FAILED');
    const expected = {
      expectedOrigin: this.origin.origin,
      expectedRPID: this.origin.hostname,
      requireUserVerification: true,
      expectedChallenge: (challenge: string) => digest(mode + ':' + challenge) === s.webauthnHash,
    };
    if (mode === 'register') {
      const result = await verifyRegistrationResponse({
        ...expected,
        response: credential as unknown as RegistrationResponseJSON,
      });
      if (!result.verified) throw Error('VERIFICATION_FAILED');
      return this.repo.enroll(s, result.registrationInfo.credential);
    }
    const key = await this.repo.key(credential.id);
    const result = await verifyAuthenticationResponse({
      ...expected,
      response: credential as unknown as AuthenticationResponseJSON,
      credential: { id: key.credentialId, publicKey: key.publicKey, counter: Number(key.counter) },
    });
    if (!result.verified) throw Error('VERIFICATION_FAILED');
    return this.repo.signIn(s, key, result.authenticationInfo.newCounter);
  }
}

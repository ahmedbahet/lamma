import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      'argon2id',
      { message, nonce, memory: 19456, passes: 2, parallelism: 1, tagLength: 32 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
import { RangeScreen, type CompromisedPasswords } from './compromised';
export class PasswordService {
  constructor(
    private readonly screen: CompromisedPasswords = new RangeScreen(
      process.env.PASSWORD_RANGE_CHECK === 'enabled' ? fetch : undefined,
    ),
  ) {}
  async hash(value: string) {
    if (Array.from(value).length < 15 || value.length > 1024 || (await this.screen.contains(value)))
      throw Error('WEAK_PASSWORD');
    const salt = randomBytes(16);
    return [
      'argon2id',
      salt.toString('base64url'),
      (await derive(value, salt)).toString('base64url'),
    ].join('$');
  }
  async matches(value: string, stored?: string) {
    const [algorithm, salt, key] = stored?.split('$') ?? [];
    const derived = await derive(value, salt ? Buffer.from(salt, 'base64url') : randomBytes(16));
    return (
      algorithm === 'argon2id' && !!key && timingSafeEqual(derived, Buffer.from(key, 'base64url'))
    );
  }
}

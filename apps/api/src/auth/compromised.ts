import { createHash } from 'node:crypto';
export interface CompromisedPasswords {
  contains(value: string): Promise<boolean>;
}
const common = new Set([
  '123456789012345',
  '1234567890123456',
  '12345678901234567890',
  'qwertyuiopasdfghjkl',
  'passwordpassword',
  'password123456789',
  'iloveyouiloveyou',
  'correct horse battery staple',
  'letmeinletmeinletmein',
  'qwerty123456789',
  'adminadminadmin',
  'passwordpassword123',
  'p@ssw0rdp@ssw0rd',
  'abc123abc123abc123',
]);
export class RangeScreen implements CompromisedPasswords {
  constructor(private readonly transport?: typeof fetch) {}
  async contains(value: string) {
    if (common.has(value.toLowerCase()) || /^(.)\1+$/su.test(value)) return true;
    if (!this.transport) return false;
    // Only the prefix leaves this process. SHA-1 is the range protocol, never the credential hash.
    const hash = createHash('sha1').update(value).digest('hex').toUpperCase();
    try {
      const result = await this.transport(
        'https://api.pwnedpasswords.com/range/' + hash.slice(0, 5),
        {
          headers: { 'Add-Padding': 'true' },
          signal: AbortSignal.timeout(2000),
          redirect: 'error',
        },
      );
      if (!result.ok) return false;
      return (await result.text()).split(/\r?\n/).some((line) => {
        const [suffix, count] = line.split(':');
        return suffix === hash.slice(5) && Number(count) > 0;
      });
    } catch {
      return false;
    }
  }
}

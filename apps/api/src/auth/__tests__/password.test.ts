import { it, expect, vi } from 'vitest';
import { randomBytes, createHash } from 'node:crypto';
import { RangeScreen } from '../compromised';
import { PasswordService } from '../password.service';
it('counts code points, accepts long pasted phrases and salts Argon2id independently', async () => {
  const service = new PasswordService(new RangeScreen());
  await expect(service.hash('🔐'.repeat(13) + 'a')).rejects.toThrow('WEAK_PASSWORD');
  await expect(service.hash('PasswordPassword')).rejects.toThrow('WEAK_PASSWORD');
  const phrase = randomBytes(80).toString('base64url') + ' مسافة ';
  const a = await service.hash(phrase),
    b = await service.hash(phrase);
  expect(a).toMatch(/^argon2id\$/);
  expect(a).not.toBe(b);
  expect(await service.matches(phrase, a)).toBe(true);
  expect(await service.matches(phrase.trim(), a)).toBe(false);
});
it('only shares five hex digits and handles padded entries and offline fallback', async () => {
  const phrase = randomBytes(24).toString('hex');
  const hash = createHash('sha1').update(phrase).digest('hex').toUpperCase();
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(hash.slice(5) + ':10\r\n'))
    .mockResolvedValueOnce(new Response(hash.slice(5) + ':0'))
    .mockRejectedValue(new Error('offline'));
  const screen = new RangeScreen(transport);
  expect(await screen.contains(phrase)).toBe(true);
  expect(transport.mock.calls[0]?.[0]).toBe(
    'https://api.pwnedpasswords.com/range/' + hash.slice(0, 5),
  );
  expect(await screen.contains(phrase)).toBe(false);
  expect(await screen.contains(phrase)).toBe(false);
  expect(await screen.contains('1234567890123456')).toBe(true);
});

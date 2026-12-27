import { afterEach, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { protectPhone, openPhone, phoneIndex } from './phone';
afterEach(() => { vi.unstubAllEnvs(); });
it('separates stable lookups from randomized authenticated fields', () => {
  vi.stubEnv('PHONE_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
  vi.stubEnv('PHONE_INDEX_KEY', randomBytes(32).toString('hex'));
  const phone = '+12025550100';
  const a = protectPhone(phone);
  expect(a.value).toBe(phoneIndex(phone));
  expect(a.phoneCipher).not.toBe(protectPhone(phone).phoneCipher);
  expect(openPhone(a.value, a.phoneCipher)).toBe(phone);
  expect(() => openPhone(a.value,a.phoneCipher,'challenge')).toThrow();
  expect(() => openPhone(phoneIndex('+12025550101'),a.phoneCipher)).toThrow();
  vi.stubEnv('PHONE_INDEX_KEY',process.env.PHONE_ENCRYPTION_KEY);
  expect(() => protectPhone(phone)).toThrow();
});

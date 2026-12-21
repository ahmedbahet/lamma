import { it, expect } from 'vitest';
import { totpMatches } from './auth.repository';
import { staffScope, mayManage } from '@lamma/permissions';
it('checks the six digit RFC 6238 suffix and rejects stale codes and absent keys', () => {
  const seed = Buffer.from('12345678901234567890');
  expect(totpMatches(seed, 1n, '287082')).toBe(true);
  expect(totpMatches(seed, 2n, '287082')).toBe(false);
  expect(totpMatches(Buffer.alloc(0), 1n, '287082')).toBe(false);
});
it('fails closed on unknown roles and restricts sensitive actions', () => {
  expect(staffScope('constructor', 'users')).toBeUndefined();
  expect(staffScope('owner', '__proto__')).toBeUndefined();
  expect(mayManage('admin', 'payments')).toBe(false);
  expect(mayManage('finance', 'payments')).toBe(true);
  expect(staffScope('moderator', 'users')).toBe('assigned');
});

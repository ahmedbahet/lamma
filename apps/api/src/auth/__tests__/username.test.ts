import { it, expect } from 'vitest';
import { username, usernameKey } from '@lamma/validation';
it('normalizes case, Arabic alef variants and digits', () => {
  expect(usernameKey('أحمد١٢')).toBe(usernameKey('احمد12'));
  expect(usernameKey('Cairo_99')).toBe(usernameKey('cairo_99'));
  for (const value of ['نورا', 'ahmed_99', 'صلاح٢٠٢٦'])
    expect(username.safeParse(value).success).toBe(true);
});
it('rejects reserved names, mixed scripts, invisible marks and unsupported lookalikes', () => {
  for (const value of [
    'aa',
    'A'.repeat(25),
    'AdM1n',
    'L_AMMA',
    'lаmma',
    'lamمa',
    'إدارة',
    'لـمة',
    'لمّة',
    'Ａbc',
    '١٢٣',
    'a\u200dbc',
  ])
    expect(username.safeParse(value).success).toBe(false);
});

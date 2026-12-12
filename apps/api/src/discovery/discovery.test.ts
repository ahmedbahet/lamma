import { expect, it } from 'vitest';
import { discoveryPreferences, discoveryQuery } from '@lamma/validation';
it('validates bounded discovery filters and explicit disclosure', () => {
  expect(discoveryQuery.safeParse({ limit: '51' }).success).toBe(false);
  expect(
    discoveryPreferences.safeParse({
      language: 'ar',
      governorate: 'Cairo',
      games: [],
      disclosed: true,
    }).success,
  ).toBe(true);
  expect(
    discoveryPreferences.safeParse({ language: 'ar', governorate: 'Cairo', games: [] }).success,
  ).toBe(false);
});

import { expect, test } from 'vitest';
import { plusPeriodEnd } from './subscriptions.repository';

test('Plus calendar terms clamp end-of-month dates and retain the UTC time', () => {
  expect(plusPeriodEnd(new Date('2028-01-31T15:20:00Z'), 'plus_monthly').toISOString()).toBe(
    '2028-02-29T15:20:00.000Z',
  );
  expect(plusPeriodEnd(new Date('2028-02-29T15:20:00Z'), 'plus_annual').toISOString()).toBe(
    '2029-02-28T15:20:00.000Z',
  );
});

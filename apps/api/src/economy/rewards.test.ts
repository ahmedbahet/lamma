import { expect, it } from 'vitest';
import { rewardDay } from './rewards.repository';

it('rolls daily caps over at Cairo midnight during summer and winter', () => {
  expect(rewardDay(new Date('2026-06-01T21:00:00Z')).toISOString()).toBe(
    '2026-06-02T00:00:00.000Z',
  );
  expect(rewardDay(new Date('2026-12-01T21:00:00Z')).toISOString()).toBe(
    '2026-12-01T00:00:00.000Z',
  );
});

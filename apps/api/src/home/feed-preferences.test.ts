import { expect, it } from 'vitest';
import { feedSnapshot } from './feed-preferences.repository';
import { feedWeights } from '@lamma/config';
import { activityQuery, feedPreference } from '@lamma/validation';

it('keeps paging snapshots bounded and validates explicit feed modes', () => {
  const now = new Date('2027-01-09T12:00:00Z');
  expect(feedSnapshot(undefined, now)).toEqual(now);
  expect(feedSnapshot('2027-01-09T11:30:00.000Z', now).toISOString()).toBe(
    '2027-01-09T11:30:00.000Z',
  );
  expect(() => feedSnapshot('2027-01-09T11:29:59.999Z', now)).toThrow('INVALID_INPUT');
  expect(() => feedSnapshot('2027-01-09T12:00:00.001Z', now)).toThrow('INVALID_INPUT');
  expect(activityQuery.safeParse({ snapshotAt: 'tomorrow' }).success).toBe(false);
  expect(feedPreference.safeParse({ mode: 'chronological' }).success).toBe(true);
  expect(feedPreference.safeParse({ mode: 'implicit' }).success).toBe(false);
  expect(Object.values(feedWeights).reduce((total, weight) => total + weight, 0)).toBe(100);
});

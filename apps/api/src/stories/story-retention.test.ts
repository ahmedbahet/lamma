import { expect, it } from 'vitest';
import { storyRetention } from './story-retention';

it('uses 24 elapsed hours and clamps six UTC calendar months', () => {
  const publication = new Date('2027-08-31T23:59:58.123Z');
  const { publishedAt, expiresAt, deleteAt } = storyRetention(publication);
  expect(publishedAt).toEqual(publication);
  expect(expiresAt.toISOString()).toBe('2027-09-01T23:59:58.123Z');
  expect(deleteAt.toISOString()).toBe('2028-02-29T23:59:58.123Z');
  expect(storyRetention(new Date('2028-08-31T00:00:00Z')).deleteAt.toISOString()).toBe(
    '2029-02-28T00:00:00.000Z',
  );
});

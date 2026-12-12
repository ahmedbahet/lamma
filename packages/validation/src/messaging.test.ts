import { expect, it } from 'vitest';
import { messagePageQuery } from './messaging';

it('validates forward and backward recovery independently and caps a page at fifty', () => {
  expect(messagePageQuery.parse({ after: '0' })).toEqual({ after: 0, limit: 50 });
  expect(messagePageQuery.parse({ before: '52', limit: '4' })).toEqual({ before: 52, limit: 4 });
  for (const query of [{ limit: 51 }, { after: -1 }, { before: 0 }, { after: 0, before: 4 }]) {
    expect(messagePageQuery.safeParse(query).success).toBe(false);
  }
});

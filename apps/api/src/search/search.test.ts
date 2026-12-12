import { expect, it } from 'vitest';
import { searchQuery } from '@lamma/validation';
it('requires a bounded search term and category for cursor pagination', () => {
  expect(searchQuery.safeParse({ q: 'a' }).success).toBe(false);
  expect(searchQuery.safeParse({ q: 'hello', limit: '51' }).success).toBe(false);
  expect(searchQuery.safeParse({ q: 'hello', cursor: 'not-a-uuid' }).success).toBe(false);
});

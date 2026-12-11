import { expect, it } from 'vitest';
import { gameMetrics } from '@lamma/event-contracts';
import { track } from './index';
it('accepts exactly the six game events without identifiers or personal content', () => {
  expect(new Set(Object.values(gameMetrics)).size).toBe(6);
  for (const name of Object.values(gameMetrics)) {
    expect(track({ name }, (e) => e)).toEqual({ name });
    for (const key of ['answer', 'nickname', 'code', 'sessionId', 'message', 'target'])
      expect(() => track({ name, [key]: 'private' }, () => {})).toThrow();
  }
});

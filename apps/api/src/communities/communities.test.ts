import { expect, it } from 'vitest';
import { communityInteraction, communityPostCreate } from '@lamma/validation';
it('rejects malformed community posts and interactions', () => {
  expect(
    communityPostCreate.safeParse({ kind: 'POLL', text: 'Q', options: ['one'], requestId: 'bad' })
      .success,
  ).toBe(false);
  expect(communityInteraction.safeParse({ op: 'vote', option: -1 }).success).toBe(false);
});

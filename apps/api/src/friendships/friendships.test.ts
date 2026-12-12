import { describe, expect, it } from 'vitest';
import { pair } from './friendships.repository';
import { friendRequestAction, friendRequestCreate } from '@lamma/validation';

describe('friendship contracts', () => {
  it('uses one canonical order and rejects self relationships', () => {
    expect(pair('b', 'a')).toEqual(pair('a', 'b'));
    expect(() => pair('a', 'a')).toThrow('DENIED');
  });
  it('rejects invalid request identifiers and transitions', () => {
    expect(friendRequestCreate.safeParse({ requestId: 'x', userId: 'x' }).success).toBe(false);
    expect(friendRequestAction.safeParse({ action: 'approve' }).success).toBe(false);
  });
});

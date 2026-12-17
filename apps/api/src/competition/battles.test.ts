import { expect, it } from 'vitest';
import { sideScores } from './battles.repository';

it('adds authoritative player points to the assigned battle side', () => {
  expect(sideScores([
    { memberId: 'a', side: 0 }, { memberId: 'b', side: 1 },
    { memberId: 'c', side: 0 }, { memberId: 'd', side: 1 },
  ], { a: 8, b: 5, c: 7, d: 2, unknown: 100 })).toEqual([15, 7]);
});

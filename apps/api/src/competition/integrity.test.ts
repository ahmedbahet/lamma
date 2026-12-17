import { expect, it } from 'vitest';
import { integritySignals } from './integrity.repository';

it('records repeated ranked pairings and flags a one-sided streak for review', () => {
  expect(integritySignals([1, 1])).toEqual([]);
  expect(integritySignals([1, -1, 0])).toEqual(['REPEATED_OPPONENT']);
  expect(integritySignals([-1, -1, -1, -1, 1])).toEqual(['REPEATED_OPPONENT', 'POSSIBLE_COLLUSION']);
  expect(integritySignals([0, 0, 0, 0])).toEqual(['REPEATED_OPPONENT']);
});

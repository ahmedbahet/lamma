import { expect, it } from 'vitest';
import { matchesChoice, matchesText, shuffle } from '../../question-helpers';

it('matches stable choice IDs and rejects other IDs', () => {
  expect(matchesChoice('a', 'a')).toBe(true);
  expect(matchesChoice('b', 'a')).toBe(false);
});

it.each([
  ['أَهْلاً', 'اهلا'],
  ['عَلَى', 'علي'],
  ['مدرسة', 'مدرسه'],
  ['  CAIRO  ', 'cairo'],
  ['١٢', '12'],
])('matches normalized text %s with %s', (input, expected) => {
  expect(matchesText(input, [expected])).toBe(true);
});

it('does not match empty or unlisted answers and leaves shuffle input intact', () => {
  expect(matchesText(' ', [''])).toBe(false);
  expect(matchesText('wrong', ['right'])).toBe(false);
  const values = [1, 2, 3];
  expect(shuffle(values, () => 0)).toEqual(values);
  expect(values).toEqual([1, 2, 3]);
});

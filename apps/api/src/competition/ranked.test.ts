import { expect, it } from 'vitest';
import { competitiveConfig, ratingWindow } from './ranked';

it('widens the competitive window every five seconds', () => {
  expect([0, 4999, 5000, 15000, 29999].map(ratingWindow)).toEqual([100, 100, 150, 250, 350]);
});

it('pins settings to approved board-game versions', () => {
  expect(competitiveConfig('xo')).toMatchObject({ version: '1', settings: { limit: 2, chat: false } });
  expect(competitiveConfig('four-in-a-row')).toMatchObject({ version: '1' });
  expect(competitiveConfig('egyptian-trivia')).toBeNull();
});

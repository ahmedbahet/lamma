import { expect, it } from 'vitest';
import { experienceLevel } from './progression';

it('uses the version-one thresholds for a new account, boundaries and the final level', () => {
  expect(experienceLevel(0)).toEqual({ xp: 0, level: 1, curveVersion: 1, nextLevelXp: 100 });
  expect(experienceLevel(5499).level).toBe(10);
  expect(experienceLevel(5500)).toEqual({
    xp: 5500,
    level: 11,
    curveVersion: 1,
    nextLevelXp: 6600,
  });
  expect(experienceLevel(495000).level).toBe(100);
  expect(experienceLevel(500000).nextLevelXp).toBeNull();
});

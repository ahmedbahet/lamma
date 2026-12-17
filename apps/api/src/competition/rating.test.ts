import { describe, expect, it } from 'vitest';
import { elo, isProvisional, ratingTier } from './rating';

describe('competitive rating', () => {
  it('applies Elo from pre-match ratings with a configurable K factor', () => {
    expect(elo(1600, 1800, 1)).toBe(1624);
    expect(elo(1800, 1600, 0)).toBe(1776);
    expect(elo(1200, 1200, 0.5)).toBe(1200);
    expect(elo(1200, 1200, 1, 48)).toBe(1224);
    expect(elo(0, 0, 0)).toBe(0);
    expect(() => elo(1200, 1200, 0, 0)).toThrow('INVALID_ELO_K');
  });

  it('uses the published inclusive tier thresholds and qualifies after ten games', () => {
    expect([0, 999, 1000, 1499, 1500, 2000, 2500, 3000].map(ratingTier)).toEqual([
      'bronze', 'bronze', 'silver', 'silver', 'gold', 'platinum', 'diamond', 'legend',
    ]);
    expect(isProvisional(9)).toBe(true);
    expect(isProvisional(10)).toBe(false);
  });
});

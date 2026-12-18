const xpCurves = {
  1: Array.from({ length: 100 }, (_, index) => 50 * index * (index + 1)),
} as const;

const activeCurveVersion = 1;

export function experienceLevel(xp: number) {
  const thresholds = xpCurves[activeCurveVersion];
  const level = thresholds.findLastIndex((threshold) => xp >= threshold) + 1;
  return {
    xp,
    level,
    curveVersion: activeCurveVersion,
    nextLevelXp: thresholds[level] ?? null,
  };
}

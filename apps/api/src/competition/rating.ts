export const initialRating = 1200;
const provisionalGames = 10;
const defaultKFactor = 32;

export function ratingTier(rating: number) {
  if (rating >= 3000) return 'legend';
  if (rating >= 2500) return 'diamond';
  if (rating >= 2000) return 'platinum';
  if (rating >= 1500) return 'gold';
  if (rating >= 1000) return 'silver';
  return 'bronze';
}

export function isProvisional(games: number) {
  return games < provisionalGames;
}

export function elo(rating: number, opponent: number, score: 0 | 0.5 | 1, k = defaultKFactor) {
  if (!Number.isInteger(k) || k < 1 || k > 128) throw Error('INVALID_ELO_K');
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.max(0, rating + Math.round(k * (score - expected)));
}

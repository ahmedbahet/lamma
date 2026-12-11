import { z } from 'zod';
import { createMovies } from '../egyptian-movies';
import type { MovieQuestion } from '../egyptian-movies/state';

export type FootballQuestion = MovieQuestion & { currentSeason: boolean };
const metadata = z.object({
  source: z.string().trim().min(1),
  reviewedAt: z.iso.date().nullable(),
  currentSeason: z.boolean(),
});

export function createFootball(
  questions: readonly FootballQuestion[],
  includeCurrentSeason = false,
) {
  for (const question of questions) metadata.parse(question);
  const eligible = questions.filter((q) => includeCurrentSeason || !q.currentSeason);
  return { ...createMovies(eligible), id: 'football-quiz' };
}

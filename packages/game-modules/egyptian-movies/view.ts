import type { State } from './state';
export function view(s: State, id: string) {
  const { ar, en, options, key, category, difficulty } = s.deck[s.index]!;
  return {
    ar,
    en,
    options,
    category,
    difficulty,
    scores: s.scores,
    answered: Object.hasOwn(s.answers, id),
    ...(s.revealed ? { correct: key } : {}),
  };
}

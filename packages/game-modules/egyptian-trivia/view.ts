import type { State } from './state';
export function view(s: State, id: string) {
  const { ar, en, options, key } = s.deck[s.index]!;
  return {
    ar,
    en,
    options,
    scores: s.scores,
    answered: !!s.answers[id],
    ...(s.revealed ? { correct: key } : {}),
  };
}

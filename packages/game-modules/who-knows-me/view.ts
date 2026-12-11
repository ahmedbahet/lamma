import { subject, type State } from './state';
import { prompts } from './content';
export function view(s: State, id: string) {
  const [ar, en, ...labels] = prompts[s.deck[s.index]!]!;
  const correct = s.answers[subject(s)];
  return {
    ar,
    en,
    options: labels.map((label, i) => ({ label, id: 'abcd'[i]! })),
    subject: subject(s),
    answered: Object.hasOwn(s.answers, id),
    scores: s.scores,
    ...(s.revealed ? { correct: correct ?? null } : {}),
  };
}

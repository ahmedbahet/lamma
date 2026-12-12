import { points } from './config';
import type { State } from './state';

export function scoreBluffs(state: State) {
  const scores = { ...state.scores };
  const byId = new Map(state.options.map((option) => [option.id, option]));
  for (const [voter, vote] of Object.entries(state.votes)) {
    const option = byId.get(vote)!;
    if (option.author === null) scores[voter]! += points.correct;
    else scores[option.author]! += points.fooled;
  }
  return scores;
}

import type { GameModule } from '@lamma/game-engine';
import { config } from './config';
import { answer } from './actions';
import type { State } from './state';
import { matchesChoice, shuffle } from '../question-helpers';
import { questions } from './content';
import { points } from './scoring';
import { view } from './view';
export const trivia: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'egyptian-trivia',
  version: '1',
  createInitialState(input, players, ctx) {
    const { timerMs, accuracyOnly } = config.parse(input);
    if (players.length < 2 || players.length > 8) throw Error('INVALID_SIZE');
    const ids = players.map((p) => p.id);
    return {
      ids,
      deck: shuffle(questions, ctx.random).map((q) => ({
        ...q,
        options: shuffle(q.options, ctx.random),
      })),
      index: 0,
      answers: {},
      scores: Object.fromEntries(ids.map((id) => [id, 0])),
      revealed: false,
      timerMs,
      accuracyOnly,
    };
  },
  validateAction(s, id, a) {
    if (s.revealed || s.answers[id]) return { valid: false, reason: 'TURN' };
    return answer.safeParse(a).success ? { valid: true } : { valid: false, reason: 'INVALID' };
  },
  applyAction(s, id, a, ctx) {
    return {
      ...s,
      answers: {
        ...s.answers,
        [id]: { option: answer.parse(a).option, remaining: ctx.deadline! - ctx.now },
      },
    };
  },
  allAnswered: (s) => s.ids.every((id) => !!s.answers[id]),
  onDeadline(s) {
    const scores = { ...s.scores };
    for (const [id, a] of Object.entries(s.answers))
      if (matchesChoice(a.option, s.deck[s.index]!.key))
        scores[id] = scores[id]! + points(a.remaining, s.timerMs, s.accuracyOnly);
    return { ...s, scores, revealed: true };
  },
  nextRound: (s) => ({ ...s, index: s.index + 1, answers: {}, revealed: false }),
  getPlayerView: view,
  getResult: (s) => (s.revealed && s.index === s.deck.length - 1 ? { scores: s.scores } : null),
};

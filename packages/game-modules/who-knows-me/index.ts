import type { GameModule } from '@lamma/game-engine';
import { shuffle } from '../egyptian-trivia/state';
import { action } from './actions';
import { config } from './config';
import { prompts } from './content';
import { score } from './scoring';
import { type State, subject } from './state';
import { view } from './view';
export const friends: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'who-knows-me',
  version: '1',
  createInitialState(input, players, ctx) {
    const { rounds } = config.parse(input);
    if (players.length < 2 || players.length > 8) throw Error('INVALID_SIZE');
    const ids = players.map((p) => p.id);
    return {
      ids,
      deck: shuffle(
        prompts.map((_, i) => i),
        ctx.random,
      ).slice(0, rounds),
      index: 0,
      answers: {},
      scores: Object.fromEntries(ids.map((id) => [id, 0])),
      revealed: false,
    };
  },
  validateAction(s, id, a) {
    if (s.revealed || Object.hasOwn(s.answers, id)) return { valid: false, reason: 'TURN' };
    return action.safeParse(a).success ? { valid: true } : { valid: false, reason: 'INVALID' };
  },
  applyAction(s, id, a) {
    const value = action.parse(a);
    return { ...s, answers: { ...s.answers, [id]: 'skip' in value ? null : value.option } };
  },
  allAnswered: (s) =>
    s.answers[subject(s)] === null || s.ids.every((id) => Object.hasOwn(s.answers, id)),
  onDeadline: (s) => ({ ...s, scores: score(s), revealed: true }),
  nextRound: (s) => ({ ...s, index: s.index + 1, answers: {}, revealed: false }),
  getPlayerView: view,
  getResult: (s) => (s.revealed && s.index === s.deck.length - 1 ? { scores: s.scores } : null),
};

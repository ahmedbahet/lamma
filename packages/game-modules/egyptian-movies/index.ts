import type { GameModule } from '@lamma/game-engine';
import { matchesChoice, shuffle } from '../question-helpers';
import { answer } from './actions';
import { config, pointsPerAnswer } from './config';
import type { MovieQuestion, State } from './state';
import { view } from './view';

export function createMovies(
  questions: readonly MovieQuestion[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'egyptian-movies',
    version: '1',
    createInitialState(input, players, ctx) {
      const settings = config.parse(input);
      if (players.length < 2 || players.length > 8) throw Error('INVALID_SIZE');
      const eligible = questions.filter(
        (q) => !settings.categories.length || settings.categories.includes(q.category),
      );
      if (eligible.length < settings.rounds) throw Error('INSUFFICIENT_QUESTIONS');
      const deck = shuffle([...eligible], ctx.random)
        .slice(0, settings.rounds)
        .sort((a, b) => a.difficulty - b.difficulty)
        .map((q) => ({ ...q, options: shuffle(q.options, ctx.random) }));
      const ids = players.map((p) => p.id);
      return {
        ids,
        deck,
        index: 0,
        answers: {},
        scores: Object.fromEntries(ids.map((id) => [id, 0])),
        revealed: false,
      };
    },
    validateAction(s, id, action) {
      if (s.revealed || Object.hasOwn(s.answers, id)) return { valid: false, reason: 'TURN' };
      const parsed = answer.safeParse(action);
      if (!parsed.success || !s.deck[s.index]!.options.some((o) => o.id === parsed.data.option))
        return { valid: false, reason: 'INVALID' };
      return { valid: true };
    },
    applyAction(s, id, action) {
      return { ...s, answers: { ...s.answers, [id]: answer.parse(action).option } };
    },
    allAnswered: (s) => s.ids.every((id) => Object.hasOwn(s.answers, id)),
    onDeadline(s) {
      const scores = { ...s.scores };
      for (const [id, option] of Object.entries(s.answers))
        if (matchesChoice(option, s.deck[s.index]!.key)) scores[id] = scores[id]! + pointsPerAnswer;
      return { ...s, scores, revealed: true };
    },
    nextRound: (s) => ({ ...s, index: s.index + 1, answers: {}, revealed: false }),
    getPlayerView: view,
    getResult: (s) => (s.revealed && s.index === s.deck.length - 1 ? { scores: s.scores } : null),
  };
}

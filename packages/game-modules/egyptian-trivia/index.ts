import type { GameModule } from '@lamma/game-engine';
import { config } from './config';
import { answer } from './actions';
import type { Question, State } from './state';
import { matchesChoice, shuffle } from '../question-helpers';
import { questions as defaultQuestions } from './content';
import { points } from './scoring';
import { view } from './view';
export function createTrivia(
  questions: Question[],
  playlist = false,
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'egyptian-trivia',
    version: '1',
    createInitialState(input, players, ctx) {
      const { timerMs, accuracyOnly } = playlist
        ? { timerMs: input.timerMs, accuracyOnly: false }
        : config.parse(input);
      if (players.length < 2 || players.length > (playlist ? 10 : 8)) throw Error('INVALID_SIZE');
      if (playlist && questions.length < input.rounds) throw Error('INSUFFICIENT_QUESTIONS');
      const ids = players.map((p) => p.id);
      return {
        ids,
        deck: shuffle(questions, ctx.random)
          .slice(0, playlist ? input.rounds : questions.length)
          .map((q) => ({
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
}
export const trivia = createTrivia(defaultQuestions);

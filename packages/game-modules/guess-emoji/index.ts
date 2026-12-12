import type { GameModule } from '@lamma/game-engine';
import { z } from 'zod';
import { matchesText, shuffle } from '../question-helpers';
import { answerPoints, settings } from './config';

export type TextQuestion = { id: string; ar: string; en: string; accepted: string[] };
export type State = {
  ids: string[];
  deck: TextQuestion[];
  index: number;
  answers: Record<string, string>;
  scores: Record<string, number>;
  revealed: boolean;
};
const answer = z.strictObject({ text: z.string().trim().min(1).max(200) });
export function view(s: State, id: string) {
  const q = s.deck[s.index]!;
  return {
    ar: q.ar,
    en: q.en,
    scores: s.scores,
    answered: Object.hasOwn(s.answers, id),
    ...(s.revealed ? { correct: q.accepted[0] } : {}),
  };
}
export function createTextGame(
  id: string,
  questions: readonly TextQuestion[],
  maxPlayers = 8,
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id,
    version: '1',
    createInitialState(input, players, ctx) {
      const { rounds } = settings.parse(input);
      if (players.length < 2 || players.length > maxPlayers) throw Error('INVALID_SIZE');
      if (questions.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      const ids = players.map((p) => p.id);
      return {
        ids,
        deck: shuffle([...questions], ctx.random).slice(0, rounds),
        index: 0,
        answers: {},
        scores: Object.fromEntries(ids.map((p) => [p, 0])),
        revealed: false,
      };
    },
    validateAction(s, id, a) {
      if (s.revealed || Object.hasOwn(s.answers, id)) return { valid: false, reason: 'TURN' };
      return answer.safeParse(a).success ? { valid: true } : { valid: false, reason: 'INVALID' };
    },
    applyAction(s, id, a) {
      return { ...s, answers: { ...s.answers, [id]: answer.parse(a).text } };
    },
    allAnswered: (s) => s.ids.every((id) => Object.hasOwn(s.answers, id)),
    onDeadline(s) {
      const scores = { ...s.scores };
      for (const [id, text] of Object.entries(s.answers))
        if (matchesText(text, s.deck[s.index]!.accepted)) scores[id] = scores[id]! + answerPoints;
      return { ...s, scores, revealed: true };
    },
    nextRound: (s) => ({ ...s, index: s.index + 1, answers: {}, revealed: false }),
    getPlayerView: view,
    getResult: (s) => (s.revealed && s.index === s.deck.length - 1 ? { scores: s.scores } : null),
  };
}
export const createEmoji = (questions: readonly TextQuestion[], maxPlayers = 8) =>
  createTextGame('guess-emoji', questions, maxPlayers);

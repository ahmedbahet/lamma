import type { GameModule } from '@lamma/game-engine';
import { z } from 'zod';
import { createTextGame, type State as TextState, type TextQuestion } from '../guess-emoji';
import { matchesText } from '../question-helpers';
import { answerPoints } from '../guess-emoji/config';
import { hintPenalty } from './config';

export type Riddle = TextQuestion & { hint: { ar: string; en: string } };
type State = Omit<TextState, 'deck'> & { deck: Riddle[]; hints: Record<string, boolean> };
const hintAction = z.strictObject({ hint: z.literal(true) });

export function createRiddles(
  questions: readonly Riddle[],
  maxPlayers = 8,
): GameModule<State, unknown, unknown> {
  const base = createTextGame('riddles', questions, maxPlayers);
  return {
    ...base,
    continueRound: undefined,
    createInitialState(input, players, ctx) {
      const state = base.createInitialState(input, players, ctx);
      return { ...state, deck: state.deck as Riddle[], hints: {} };
    },
    validateAction(state, player, action, ctx) {
      if (hintAction.safeParse(action).success) {
        if (state.revealed || Object.hasOwn(state.answers, player) || state.hints[player])
          return { valid: false, reason: 'TURN' };
        return { valid: true };
      }
      return base.validateAction(state, player, action, ctx);
    },
    applyAction(state, player, action, ctx) {
      if (hintAction.safeParse(action).success)
        return { ...state, hints: { ...state.hints, [player]: true } };
      return { ...state, answers: base.applyAction(state, player, action, ctx).answers };
    },
    onDeadline(state) {
      const scores = { ...state.scores };
      for (const [id, text] of Object.entries(state.answers))
        if (matchesText(text, state.deck[state.index]!.accepted))
          scores[id] = scores[id]! + answerPoints - (state.hints[id] ? hintPenalty : 0);
      return { ...state, scores, revealed: true };
    },
    nextRound: (state) => ({
      ...state,
      index: state.index + 1,
      answers: {},
      hints: {},
      revealed: false,
    }),
    getPlayerView(state, player) {
      return {
        ...base.getPlayerView(state, player),
        ...(state.hints[player] ? { hint: state.deck[state.index]!.hint } : {}),
      };
    },
  };
}

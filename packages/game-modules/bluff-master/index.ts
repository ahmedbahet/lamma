import type { GameModule } from '@lamma/game-engine';
import { createHash } from 'node:crypto';
import { normalizeArabic } from '@lamma/localization';
import { shuffle } from '../question-helpers';
import { allowedSocialText } from '../social-text';
import { bluffIntent } from './actions';
import { config } from './config';
import { scoreBluffs } from './scoring';
import type { BluffPrompt, State } from './state';
import { bluffView } from './view';

const canonical = (text: string) =>
  normalizeArabic(text.normalize('NFKC').toLowerCase()).replace(/[^\p{L}\p{N}]/gu, '');

export function createBluffMaster(
  prompts: readonly BluffPrompt[],
): GameModule<State, unknown, ReturnType<typeof bluffView>> {
  return {
    id: 'bluff-master',
    version: '1',
    createInitialState(input, players, ctx) {
      const { rounds, contentLocale } = config.parse(input);
      if (players.length < 3 || players.length > 10) throw Error('INVALID_SIZE');
      if (prompts.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      return {
        players: players.map(({ id }) => id),
        deck: shuffle([...prompts], ctx.random).slice(0, rounds),
        index: 0,
        language: contentLocale === 'en' ? 'en' : 'ar',
        stage: 'bluff',
        bluffs: {},
        options: [],
        votes: {},
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
      };
    },
    validateAction(state, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || state.stage === 'reveal')
        return { valid: false, reason: 'WRONG_PHASE' };
      const action = bluffIntent.safeParse(raw);
      if (!action.success) return { valid: false, reason: 'INVALID' };
      if (state.stage === 'bluff' && 'text' in action.data) {
        if (Object.hasOwn(state.bluffs, player)) return { valid: false, reason: 'TURN' };
        const value = canonical(action.data.text);
        const { answer, accepted } = state.deck[state.index]!;
        const existing = [answer.ar, answer.en, ...accepted, ...Object.values(state.bluffs)];
        return value &&
          allowedSocialText(action.data.text) &&
          !existing.some((item) => canonical(item) === value)
          ? { valid: true }
          : { valid: false, reason: 'INVALID' };
      }
      if (state.stage === 'vote' && 'option' in action.data) {
        if (Object.hasOwn(state.votes, player)) return { valid: false, reason: 'TURN' };
        const { option } = action.data;
        const choice = state.options.find(({ id }) => id === option);
        if (choice && choice.author !== player) return { valid: true };
      }
      return { valid: false, reason: 'INVALID' };
    },
    applyAction(state, player, raw) {
      const action = bluffIntent.parse(raw);
      return 'text' in action
        ? { ...state, bluffs: { ...state.bluffs, [player]: action.text } }
        : { ...state, votes: { ...state.votes, [player]: action.option } };
    },
    allAnswered(state) {
      const responses = state.stage === 'bluff' ? state.bluffs : state.votes;
      return state.players.every((player) => Object.hasOwn(responses, player));
    },
    continueRound(state, ctx) {
      if (state.stage !== 'bluff') return null;
      const choices = [
        ...Object.entries(state.bluffs).map(([author, text]) => ({
          author,
          label: text,
        })),
        { author: null, label: state.deck[state.index]!.answer[state.language] },
      ];
      return {
        ...state,
        stage: 'vote',
        options: shuffle(choices, ctx.random).map((choice) => ({
          ...choice,
          id: createHash('sha256').update(canonical(choice.label)).digest('hex'),
        })),
      };
    },
    onDeadline: (state) => ({ ...state, stage: 'reveal', scores: scoreBluffs(state) }),
    nextRound: (state) => ({
      ...state,
      index: state.index + 1,
      stage: 'bluff',
      bluffs: {},
      options: [],
      votes: {},
    }),
    getPlayerView: bluffView,
    getResult: (state) =>
      state.stage === 'reveal' && state.index === state.deck.length - 1
        ? { scores: state.scores }
        : null,
  };
}

import { z } from 'zod';
import type { GameModule, PollOption, PollResult } from '@lamma/game-engine';
import { socialPrompt } from '../social-content';
import { shuffle } from '../question-helpers';

type Prompt = z.infer<typeof socialPrompt>;
type State = {
  deck: Prompt[];
  players: string[];
  index: number;
  stage: 'preferences' | 'vote' | 'reveal';
  nominated: Record<string, boolean>;
  left: string[];
  votes: Record<string, string>;
  scores: Record<string, number>;
  polls: PollResult[];
};
const vote = z.strictObject({ option: z.string().min(1).max(64) });
const config = z.object({ rounds: z.int().min(1).max(100) });
function nominees(state: State): Omit<PollOption, 'votes'>[] {
  return state.players.flatMap((id, index) =>
    state.nominated[id] ? [{ id, seat: index + 1, ar: '', en: '' }] : [],
  );
}
function view(state: State, player: string) {
  const { ar, en } = state.deck[state.index]!;
  const waiting = state.stage === 'preferences';
  if (state.left.includes(player))
    return {
      ar,
      en,
      scores: state.scores,
      answered: true,
      social: { controls: [], options: [], message: 'leftPoll' },
    };
  const options = waiting ? [] : (state.polls[state.index]?.options ?? nominees(state));
  const answered = Object.hasOwn(waiting ? state.nominated : state.votes, player);
  const controls = [];
  if (waiting && !answered) controls.push('joinNominations');
  if (waiting && (!answered || state.nominated[player])) controls.push('optOut');
  if (state.stage === 'vote') {
    if (!answered) controls.push('skip');
    if (state.nominated[player]) controls.push('optOut');
  }
  if (state.stage !== 'reveal') controls.push('leavePoll');
  return {
    ar,
    en,
    scores: state.scores,
    answered,
    social: { controls, options, ...(waiting && { message: 'nominationPrompt' }) },
  };
}
export function createMostLikelyTo(
  prompts: Prompt[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'most-likely-to',
    version: '1',
    createInitialState(input, players, ctx) {
      if (players.length < 3 || players.length > 15) throw Error('INVALID_SIZE');
      const { rounds } = config.parse(input);
      if (prompts.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      return {
        deck: shuffle(prompts, ctx.random).slice(0, rounds),
        players: players.map(({ id }) => id),
        index: 0,
        stage: 'preferences',
        nominated: {},
        left: [],
        votes: {},
        polls: [],
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
      };
    },
    validateAction(state, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || state.stage === 'reveal')
        return { valid: false, reason: 'WRONG_PHASE' };
      const parsed = vote.safeParse(raw);
      if (!parsed.success) return { valid: false, reason: 'INVALID' };
      const { option } = parsed.data;
      const { social, answered } = view(state, player);
      if (social.controls.includes(option)) return { valid: true };
      if (answered) return { valid: false, reason: 'TURN' };
      return state.stage === 'vote' && state.nominated[option] === true
        ? { valid: true }
        : { valid: false, reason: 'INVALID' };
    },
    applyAction(state, player, raw) {
      const { option } = vote.parse(raw);
      if (option === 'leavePoll') {
        return {
          ...state,
          left: [...state.left, player],
          nominated: { ...state.nominated, [player]: false },
          votes: Object.fromEntries(
            Object.entries(state.votes).filter(
              ([voter, target]) => voter !== player && target !== player,
            ),
          ),
          polls: state.polls.map((poll) => ({
            ...poll,
            options: poll.options.filter(({ id }) => id !== player),
          })),
        };
      }
      if (state.stage === 'preferences')
        return {
          ...state,
          nominated: { ...state.nominated, [player]: option === 'joinNominations' },
        };
      if (option === 'optOut')
        return {
          ...state,
          nominated: { ...state.nominated, [player]: false },
          votes: Object.fromEntries(
            Object.entries(state.votes).filter(([, target]) => target !== player),
          ),
          polls: state.polls.map((poll) => ({
            ...poll,
            options: poll.options.filter(({ id }) => id !== player),
          })),
        };
      return { ...state, votes: { ...state.votes, [player]: option } };
    },
    allAnswered: (state) =>
      state.players.every(
        (player) =>
          state.left.includes(player) ||
          Object.hasOwn(state.stage === 'preferences' ? state.nominated : state.votes, player),
      ),
    continueRound: (state) => (state.stage === 'preferences' ? { ...state, stage: 'vote' } : null),
    onDeadline(state) {
      const { ar, en } = state.deck[state.index]!;
      const options = nominees(state).map((nominee) => ({
        ...nominee,
        votes: Object.values(state.votes).filter((vote) => vote === nominee.id).length,
      }));
      return { ...state, stage: 'reveal', polls: [...state.polls, { ar, en, options }] };
    },
    nextRound: (state) => ({ ...state, index: state.index + 1, stage: 'vote', votes: {} }),
    getPlayerView: view,
    getResult: (state) =>
      state.polls.length === state.deck.length
        ? { scores: state.scores, polls: state.polls }
        : null,
  };
}

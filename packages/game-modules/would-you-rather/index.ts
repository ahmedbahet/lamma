import { z } from 'zod';
import type { GameModule, PollResult } from '@lamma/game-engine';
import { bilingual, socialPrompt } from '../social-content';
import { shuffle } from '../question-helpers';

export const choicePrompt = socialPrompt.extend({ choices: z.tuple([bilingual, bilingual]) });
type Prompt = z.infer<typeof choicePrompt>;
type State = {
  deck: Prompt[];
  index: number;
  scores: Record<string, number>;
  votes: Record<string, string>;
  polls: PollResult[];
};
const vote = z.strictObject({ option: z.enum(['a', 'b']) });
const settings = z.object({ rounds: z.int().min(1).max(100) });
const choices = (prompt: Prompt) =>
  prompt.choices.map((choice, index) => ({
    ...choice,
    id: index === 0 ? 'a' : 'b',
  }));
function view(state: State, player: string) {
  const { ar, en } = state.deck[state.index]!;
  return {
    ar,
    en,
    scores: state.scores,
    answered: Object.hasOwn(state.votes, player),
    social: {
      controls: [],
      options: state.polls[state.index]?.options ?? choices(state.deck[state.index]!),
    },
  };
}
export function createWouldYouRather(
  prompts: Prompt[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'would-you-rather',
    version: '1',
    createInitialState(input, players, ctx) {
      if (players.length < 2 || players.length > 20) throw Error('INVALID_SIZE');
      const { rounds } = settings.parse(input);
      if (prompts.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      return {
        deck: shuffle(prompts, ctx.random).slice(0, rounds),
        index: 0,
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
        votes: {},
        polls: [],
      };
    },
    validateAction(state, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || state.polls[state.index])
        return { valid: false, reason: 'WRONG_PHASE' };
      if (Object.hasOwn(state.votes, player)) return { valid: false, reason: 'TURN' };
      return vote.safeParse(raw).success ? { valid: true } : { valid: false, reason: 'INVALID' };
    },
    applyAction: (state, player, raw) => ({
      ...state,
      votes: { ...state.votes, [player]: vote.parse(raw).option },
    }),
    allAnswered: (state) => Object.keys(state.votes).length === Object.keys(state.scores).length,
    onDeadline(state) {
      const prompt = state.deck[state.index]!;
      const options = choices(prompt).map((choice) => ({
        ...choice,
        votes: Object.values(state.votes).filter((pick) => pick === choice.id).length,
      }));
      return { ...state, polls: [...state.polls, { ar: prompt.ar, en: prompt.en, options }] };
    },
    nextRound: (state) => ({ ...state, index: state.index + 1, votes: {} }),
    getPlayerView: view,
    getResult: (state) =>
      state.polls.length === state.deck.length
        ? { scores: state.scores, polls: state.polls }
        : null,
  };
}

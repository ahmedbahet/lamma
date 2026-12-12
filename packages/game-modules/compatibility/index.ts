import type { CompatibilityResult, GameModule, Similarity } from '@lamma/game-engine';
import { z } from 'zod';
import { choicePrompt } from '../would-you-rather';
import { shuffle } from '../question-helpers';

type Prompt = z.infer<typeof choicePrompt>;
const input = z.strictObject({
  option: z.enum(['consentYes', 'consentNo', 'a', 'b', 'skip', 'shareYes', 'shareNo']),
});
type Choice = z.infer<typeof input>['option'];
type State = {
  deck: Prompt[];
  index: number;
  stage: 'consent' | 'answer' | 'share' | 'finished';
  responses: Record<string, Choice>;
  scores: Record<string, number>;
  summary: Similarity;
  outcome: CompatibilityResult | null;
};
const settings = z.object({ rounds: z.int().min(1).max(100) });
const stopped = { summary: null, shareAllowed: false };

function view(state: State, player: string) {
  const answered = Object.hasOwn(state.responses, player);
  const prompt = state.stage === 'answer' ? state.deck[state.index]! : null;
  const controls = answered
    ? state.stage === 'consent' && state.responses[player] === 'consentYes'
      ? ['consentNo']
      : state.stage === 'share' && state.responses[player] === 'shareYes'
        ? ['shareNo']
        : []
    : {
        consent: ['consentYes', 'consentNo'],
        answer: ['skip'],
        share: ['shareYes', 'shareNo'],
        finished: [],
      }[state.stage];
  return {
    ar: prompt?.ar ?? '',
    en: prompt?.en ?? '',
    scores: state.scores,
    answered,
    social: {
      controls,
      ...(prompt && {
        options: prompt.choices.map((choice, index) => ({ ...choice, id: index ? 'b' : 'a' })),
      }),
      ...(state.stage === 'consent' && { message: 'compatibilityConsent' }),
      ...(state.stage === 'share' && { message: 'compatibilityShare', summary: state.summary }),
      ...(state.stage === 'finished' && { message: 'compatibilityFinished' }),
    },
  };
}
const answeredByBoth = (state: State) => Object.keys(state.responses).length === 2;
const both = (state: State, choice: Choice) =>
  answeredByBoth(state) && Object.values(state.responses).every((response) => response === choice);
function tally(state: State): Similarity {
  const [left, right] = Object.values(state.responses);
  const key =
    left === 'skip' || right === 'skip' ? 'declined' : left === right ? 'matched' : 'different';
  return { ...state.summary, [key]: state.summary[key] + 1 };
}

export function createCompatibility(
  prompts: Prompt[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'compatibility',
    version: '1',
    createInitialState(config, players, ctx) {
      if (players.length !== 2) throw Error('INVALID_SIZE');
      const { rounds } = settings.parse(config);
      if (prompts.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      return {
        deck: shuffle(prompts, ctx.random).slice(0, rounds),
        index: 0,
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
        stage: 'consent',
        responses: {},
        summary: { matched: 0, different: 0, declined: 0 },
        outcome: null,
      };
    },
    validateAction(state, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || state.stage === 'finished')
        return { valid: false, reason: 'WRONG_PHASE' };
      const parsed = input.safeParse(raw);
      if (!parsed.success) return { valid: false, reason: 'INVALID' };
      const { option } = parsed.data;
      const { answered, social } = view(state, player);
      if (social.controls.includes(option)) return { valid: true };
      if (answered) return { valid: false, reason: 'TURN' };
      return social.options?.some(({ id }) => id === option)
        ? { valid: true }
        : { valid: false, reason: 'INVALID' };
    },
    applyAction: (state, player, raw) => ({
      ...state,
      responses: { ...state.responses, [player]: input.parse(raw).option },
    }),
    allAnswered: (state) =>
      answeredByBoth(state) ||
      Object.values(state.responses).includes('consentNo') ||
      Object.values(state.responses).includes('shareNo'),
    continueRound(state) {
      if (state.stage === 'consent' && both(state, 'consentYes'))
        return { ...state, stage: 'answer', responses: {} };
      if (
        state.stage === 'answer' &&
        answeredByBoth(state) &&
        state.index === state.deck.length - 1
      )
        return { ...state, stage: 'share', summary: tally(state), responses: {} };
      return null;
    },
    onDeadline(state) {
      if (state.stage === 'share')
        return {
          ...state,
          stage: 'finished',
          responses: {},
          outcome: { summary: state.summary, shareAllowed: both(state, 'shareYes') },
        };
      if (state.stage === 'answer' && answeredByBoth(state))
        return { ...state, summary: tally(state) };
      return { ...state, stage: 'finished', responses: {}, outcome: stopped };
    },
    nextRound: (state) => ({ ...state, index: state.index + 1, responses: {} }),
    getPlayerView: view,
    getResult: (state) =>
      state.outcome ? { scores: state.scores, compatibility: state.outcome } : null,
  };
}

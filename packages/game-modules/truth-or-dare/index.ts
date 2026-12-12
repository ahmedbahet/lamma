import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
import { socialPrompt } from '../social-content';
import { shuffle } from '../question-helpers';

export const truthPrompt = socialPrompt.extend({ kind: z.enum(['truth', 'dare']) });
type Prompt = z.infer<typeof truthPrompt>;
const config = z.object({
  rounds: z.int().min(1).max(100),
  categories: z.array(z.string()).max(1).default([]),
});
const action = z.strictObject({ option: z.enum(['truth', 'dare', 'skip', 'done']) });
type Selection = z.infer<typeof action>['option'];
type State = {
  decks: Record<'truth' | 'dare', Prompt[]>;
  selections: Record<string, Selection>;
  scores: Record<string, number>;
  index: number;
  revealed: boolean;
};
function view(state: State, id: string) {
  const selected = state.selections[id];
  const prompt =
    selected === 'truth' || selected === 'dare' ? state.decks[selected][state.index]! : null;
  const answered = selected === 'skip' || selected === 'done';
  const controls =
    state.revealed || answered ? [] : prompt ? ['done', 'skip'] : ['truth', 'dare', 'skip'];
  return {
    ar: prompt?.ar ?? '',
    en: prompt?.en ?? '',
    scores: state.scores,
    answered,
    social: { controls },
  };
}
export function createTruthOrDare(
  prompts: Prompt[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'truth-or-dare',
    version: '1',
    createInitialState(input, players, ctx) {
      if (players.length < 2 || players.length > 10) throw Error('INVALID_SIZE');
      const { rounds, categories } = config.parse(input);
      const pool = prompts.filter(
        ({ category }) => !categories.length || category === categories[0],
      );
      const deck = (kind: Prompt['kind']) =>
        shuffle(
          pool.filter((prompt) => prompt.kind === kind),
          ctx.random,
        ).slice(0, rounds);
      const decks = { truth: deck('truth'), dare: deck('dare') };
      if (decks.truth.length < rounds || decks.dare.length < rounds)
        throw Error('INSUFFICIENT_QUESTIONS');
      return {
        decks,
        selections: {},
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
        index: 0,
        revealed: false,
      };
    },
    validateAction(state, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || state.revealed)
        return { valid: false, reason: 'WRONG_PHASE' };
      const parsed = action.safeParse(raw);
      if (!parsed.success) return { valid: false, reason: 'INVALID' };
      return view(state, player).social.controls.includes(parsed.data.option)
        ? { valid: true }
        : { valid: false, reason: 'TURN' };
    },
    applyAction: (state, player, raw) => ({
      ...state,
      selections: { ...state.selections, [player]: action.parse(raw).option },
    }),
    allAnswered: (state) =>
      Object.keys(state.scores).every((id) =>
        ['done', 'skip'].includes(state.selections[id] ?? ''),
      ),
    onDeadline: (state) => ({ ...state, revealed: true }),
    nextRound: (state) => ({ ...state, index: state.index + 1, revealed: false, selections: {} }),
    getPlayerView: view,
    getResult: (state) =>
      state.revealed && state.index === state.decks.truth.length - 1
        ? { scores: state.scores, unscored: true }
        : null,
  };
}

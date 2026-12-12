import type { State } from './state';

export function bluffView(state: State, player: string) {
  const { ar, en } = state.deck[state.index]!;
  return {
    ar,
    en,
    scores: state.scores,
    answered: Object.hasOwn(state.stage === 'bluff' ? state.bluffs : state.votes, player),
    bluff: {
      stage: state.stage,
      options: state.options.map(({ id, label, author }) => ({
        id,
        label,
        disabled: author === player,
      })),
    },
    ...(state.stage === 'reveal' && {
      correct: state.options.find((option) => option.author === null)!.id,
    }),
  };
}

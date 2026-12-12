import { z } from 'zod';
import type { GameModule, PollResult } from '@lamma/game-engine';

export const playlistGames = [
  'egyptian-trivia',
  'guess-emoji',
  'riddles',
  'would-you-rather',
  'word-challenge',
] as const;
type Slug = (typeof playlistGames)[number];
type Child = GameModule<unknown, unknown, unknown>;
const settings = z.object({
  categories: z
    .array(z.enum(playlistGames))
    .min(1)
    .max(playlistGames.length)
    .refine((items) => new Set(items).size === items.length),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  rounds: z.int().min(1).max(10),
});
const timers = { easy: 30000, medium: 20000, hard: 12000 };
type State = {
  order: Slug[];
  games: Partial<Record<Slug, unknown>>;
  players: string[];
  timer: number;
  index: number;
  scores: Record<string, number>;
  polls: PollResult[];
  complete: boolean;
};

export function createEgyptianChallenge(
  modules: Partial<Record<Slug, Child>>,
): GameModule<State, unknown, unknown> {
  const active = (state: State) => {
    const slug = state.order[state.index]!;
    return { slug, module: modules[slug]!, state: state.games[slug] };
  };
  const update = (state: State, slug: Slug, child: unknown) => ({
    ...state,
    games: { ...state.games, [slug]: child },
  });
  const scoresAt = (game: Child, nested: unknown, player: string) => {
    const view = game.getPlayerView(nested, player);
    return z.object({ scores: z.record(z.string(), z.number()) }).parse(view).scores;
  };
  const totalScores = (state: State) => {
    const totals = { ...state.scores };
    for (const slug of Object.keys(state.games) as Slug[]) {
      const scores = scoresAt(modules[slug]!, state.games[slug], state.players[0]!);
      for (const id of state.players) totals[id] = totals[id]! + (scores[id] ?? 0);
    }
    return totals;
  };
  return {
    id: 'egyptian-challenge',
    version: '1',
    createInitialState(config, players, ctx) {
      if (players.length < 2 || players.length > 10) throw Error('INVALID_SIZE');
      const { categories, difficulty, rounds } = settings.parse(config);
      if (categories.length > rounds) throw Error('INVALID_PLAYLIST');
      const timer = Math.min(config.timerMs, timers[difficulty]);
      const order = Array.from({ length: rounds }, (_, i) => categories[i % categories.length]!);
      const games = Object.fromEntries(
        categories.map((slug) => {
          const module = modules[slug];
          if (!module) throw Error('INSUFFICIENT_QUESTIONS');
          return [
            slug,
            module.createInitialState(
              { rounds: order.filter((id) => id === slug).length, timerMs: timer },
              players,
              ctx,
            ),
          ];
        }),
      );
      return {
        order,
        games,
        players: players.map(({ id }) => id),
        timer,
        index: 0,
        complete: false,
        polls: [],
        scores: Object.fromEntries(players.map(({ id }) => [id, 0])),
      };
    },
    activeDelay: (state) => state.timer,
    validateAction(state, player, acting, ctx) {
      if (state.complete || ctx.phase !== 'ROUND_ACTIVE')
        return { valid: false, reason: 'WRONG_PHASE' };
      if (!state.players.includes(player)) return { valid: false, reason: 'FORBIDDEN' };
      const game = active(state);
      return game.module.validateAction(game.state, player, acting, ctx);
    },
    applyAction(state, player, action, ctx) {
      const game = active(state);
      return update(state, game.slug, game.module.applyAction(game.state, player, action, ctx));
    },
    allAnswered(state) {
      const game = active(state);
      return game.module.allAnswered?.(game.state) ?? false;
    },
    onDeadline(state, ctx) {
      const game = active(state);
      const resultState = game.module.onDeadline(game.state, ctx);
      const polls = game.module.getResult(resultState)?.polls ?? [];
      return {
        ...update(state, game.slug, resultState),
        polls: [...state.polls, ...polls],
        complete: state.index === state.order.length - 1,
      };
    },
    nextRound(state) {
      const nextIndex = state.index + 1;
      const { slug, module, state: next } = active({ ...state, index: nextIndex });
      return update(
        { ...state, index: nextIndex },
        slug,
        state.order.slice(0, nextIndex).includes(slug) ? (module.nextRound?.(next) ?? next) : next,
      );
    },
    getPlayerView(state, id) {
      const game = active(state);
      return {
        challenge: { slug: game.slug, view: game.module.getPlayerView(game.state, id) },
        scores: totalScores(state),
      };
    },
    getResult(state) {
      return state.complete
        ? { scores: totalScores(state), ...(state.polls.length > 0 && { polls: state.polls }) }
        : null;
    },
  };
}

import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
import type { SecretWord } from '../party-words';
import { matchesText, shuffle } from '../question-helpers';
import { allowedSocialText } from '../social-text';

const coordinate = z.int().min(0).max(1000);
const segment = z.tuple([coordinate, coordinate, coordinate, coordinate]);
type Segment = z.infer<typeof segment>;
const action = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('stroke'),
    batch: z.int().min(0).max(59),
    segments: z.array(segment).min(1).max(24),
  }),
  z.strictObject({ kind: z.literal('guess'), text: z.string().trim().min(1).max(80) }),
  z.strictObject({
    kind: z.literal('report'),
    reason: z.enum([
      'harassment', 'threats', 'impersonation', 'scam', 'spam', 'sexual_harassment',
      'suspected_underage', 'prohibited_media', 'dangerous_behavior', 'privacy_violation',
      'hate_or_abuse', 'cheating', 'unsafe', 'other',
    ]).optional(),
  }),
]);
type State = {
  players: string[];
  deck: SecretWord[];
  index: number;
  batches: Segment[][];
  strokeAt: number | null;
  guesses: Record<string, { at: number; attempts: number }>;
  solved: string[];
  reports: string[];
  scores: Record<string, number>;
  finished: boolean;
};

const drawer = (state: State) => state.players[state.index % state.players.length]!;
function view(state: State, player: string) {
  const drawing = player === drawer(state);
  const { ar, en } = state.deck[state.index]!;
  return {
    scores: state.scores,
    drawing: {
      drawer: drawing,
      ...(drawing && { word: { ar, en } }),
      batches: state.batches,
      solved: state.solved.includes(player),
      reported: state.reports.includes(player),
      finished: state.finished,
    },
  };
}

export function createDrawAndGuess(
  words: SecretWord[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'draw-and-guess',
    version: '1',
    createInitialState(input, roster, ctx) {
      if (roster.length < 3 || roster.length > 10) throw Error('INVALID_SIZE');
      const rounds = z.int().min(1).max(10).parse(input.rounds);
      if (words.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      const players = shuffle(
        roster.map(({ id }) => id),
        ctx.random,
      );
      return {
        players,
        deck: shuffle(words, ctx.random).slice(0, rounds),
        index: 0,
        batches: [],
        strokeAt: null,
        guesses: {},
        solved: [],
        reports: [],
        finished: false,
        scores: Object.fromEntries(players.map((id) => [id, 0])),
      };
    },
    validateAction(state, player, raw, ctx) {
      if (!state.players.includes(player)) return { valid: false, reason: 'FORBIDDEN' };
      if (ctx.phase !== 'ROUND_ACTIVE' || state.finished)
        return { valid: false, reason: 'WRONG_PHASE' };
      const parsed = action.safeParse(raw);
      if (!parsed.success) return { valid: false, reason: 'INVALID' };
      const intent = parsed.data;
      if ((intent.kind === 'stroke') !== (drawer(state) === player))
        return { valid: false, reason: 'TURN' };
      if (intent.kind === 'stroke') {
        if (intent.batch !== state.batches.length) return { valid: false, reason: 'INVALID' };
        if (state.strokeAt !== null && ctx.now - state.strokeAt < 200)
          return { valid: false, reason: 'RATE_LIMIT' };
      } else if (intent.kind === 'report') {
        if (!state.batches.length || state.reports.includes(player))
          return { valid: false, reason: 'INVALID' };
      } else {
        if (state.solved.includes(player) || !allowedSocialText(intent.text))
          return { valid: false, reason: 'INVALID' };
        const prev = state.guesses[player];
        if (prev && (prev.attempts >= 20 || ctx.now - prev.at < 750))
          return { valid: false, reason: 'RATE_LIMIT' };
      }
      return { valid: true };
    },
    applyAction(state, player, raw, ctx) {
      const intent = action.parse(raw);
      if (intent.kind === 'stroke')
        return { ...state, batches: [...state.batches, intent.segments], strokeAt: ctx.now };
      if (intent.kind === 'report') return { ...state, reports: [...state.reports, player] };
      const guesses = {
        ...state.guesses,
        [player]: { at: ctx.now, attempts: (state.guesses[player]?.attempts ?? 0) + 1 },
      };
      if (!matchesText(intent.text, state.deck[state.index]!.accepted))
        return { ...state, guesses };
      const artist = drawer(state);
      return {
        ...state,
        guesses,
        solved: [...state.solved, player],
        scores: {
          ...state.scores,
          [artist]: state.scores[artist]! + 1,
          [player]: state.scores[player]! + 1,
        },
      };
    },
    allAnswered(state) {
      return state.solved.length === state.players.length - 1;
    },
    onDeadline(state) {
      return { ...state, finished: true };
    },
    nextRound(state) {
      return {
        ...state,
        index: state.index + 1,
        batches: [],
        strokeAt: null,
        guesses: {},
        solved: [],
        reports: [],
        finished: false,
      };
    },
    getPlayerView: view,
    getResult(state) {
      return state.finished && state.index + 1 === state.deck.length
        ? { scores: state.scores }
        : null;
    },
  };
}

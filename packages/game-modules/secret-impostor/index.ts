import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
import type { SecretWord } from '../party-words';
import { matchesText, shuffle } from '../question-helpers';
import { allowedSocialText } from '../social-text';

const options = z.object({
  rounds: z.int().min(1).max(12),
  impostorRule: z.enum(['elimination', 'lastGuess']).default('elimination'),
});
const text = z.string().trim().min(1).max(80);
const action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('clue'), text }),
  z.strictObject({ kind: z.literal('discussion'), text }),
  z.strictObject({ kind: z.literal('vote'), seat: z.int().min(1).max(12) }),
  z.strictObject({ kind: z.literal('guess'), text }),
]);
type Stage = 'clue' | 'discussion' | 'vote' | 'guess' | 'reveal';
type State = {
  players: string[];
  deck: SecretWord[];
  impostors: string[];
  index: number;
  rule: z.infer<typeof options>['impostorRule'];
  stage: Stage;
  clues: Record<string, string>;
  remarks: Record<string, string>;
  votes: Record<string, number>;
  guess: boolean | null;
  scores: Record<string, number>;
};

const secret = (state: State) => state.deck[state.index]!;
const impostor = (state: State) => state.impostors[state.index]!;

function caught(state: State) {
  const counts = state.players.map(
    (_, i) => Object.values(state.votes).filter((v) => v === i + 1).length,
  );
  const target = counts[state.players.indexOf(impostor(state))]!;
  return target > 0 && counts.filter((count) => count >= target).length === 1;
}

function view(state: State, player: string) {
  const isImpostor = player === impostor(state);
  const { category, ar, en } = secret(state);
  const seatText = (entries: Record<string, string>) =>
    state.players.flatMap((id, i) => (entries[id] ? [{ seat: i + 1, text: entries[id]! }] : []));
  const entries = { clue: state.clues, discussion: state.remarks, vote: state.votes };
  const stage = state.stage;
  return {
    scores: { [player]: state.scores[player]! },
    impostor: {
      stage,
      ownSeat: state.players.indexOf(player) + 1,
      role: isImpostor ? ('impostor' as const) : ('crew' as const),
      category,
      ...(!isImpostor && { word: { ar, en } }),
      clues: stage === 'clue' ? [] : seatText(state.clues),
      remarks: ['clue', 'discussion'].includes(stage) ? [] : seatText(state.remarks),
      candidates:
        stage === 'vote' ? state.players.flatMap((id, i) => (id === player ? [] : [i + 1])) : [],
      answered:
        stage === 'reveal' ||
        (stage === 'guess'
          ? !isImpostor || state.guess !== null
          : Object.hasOwn(entries[stage], player)),
    },
  };
}

export function createSecretImpostor(
  words: SecretWord[],
): GameModule<State, unknown, ReturnType<typeof view>> {
  return {
    id: 'secret-impostor',
    version: '1',
    createInitialState(input, roster, ctx) {
      if (roster.length < 4 || roster.length > 12) throw Error('INVALID_SIZE');
      const { rounds, impostorRule } = options.parse(input);
      if (words.length < rounds) throw Error('INSUFFICIENT_QUESTIONS');
      const players = roster.map(({ id }) => id);
      return {
        players,
        deck: shuffle(words, ctx.random).slice(0, rounds),
        impostors: Array.from(
          { length: rounds },
          () => players[Math.floor(ctx.random() * players.length)]!,
        ),
        index: 0,
        rule: impostorRule,
        stage: 'clue',
        clues: {},
        remarks: {},
        votes: {},
        guess: null,
        scores: Object.fromEntries(players.map((id) => [id, 0])),
      };
    },
    validateAction(state, player, raw, ctx) {
      if (!state.players.includes(player)) return { valid: false, reason: 'FORBIDDEN' };
      const parsed = action.safeParse(raw);
      if (!parsed.success) return { valid: false, reason: 'INVALID' };
      const intent = parsed.data;
      if (ctx.phase !== 'ROUND_ACTIVE' || state.stage !== intent.kind)
        return { valid: false, reason: 'WRONG_PHASE' };
      if (view(state, player).impostor.answered) return { valid: false, reason: 'TURN' };
      if (intent.kind === 'vote') {
        const target = state.players[intent.seat - 1];
        if (!target || target === player) return { valid: false, reason: 'INVALID' };
      } else if (
        !allowedSocialText(intent.text) ||
        (intent.kind !== 'guess' &&
          intent.text
            .split(/[^\p{L}\p{M}\p{N}]+/u)
            .some((word) => matchesText(word, secret(state).accepted)))
      ) {
        return { valid: false, reason: 'INVALID' };
      }
      return { valid: true };
    },
    applyAction(state, player, raw) {
      const intent = action.parse(raw);
      switch (intent.kind) {
        case 'clue':
          return { ...state, clues: { ...state.clues, [player]: intent.text } };
        case 'discussion':
          return { ...state, remarks: { ...state.remarks, [player]: intent.text } };
        case 'vote':
          return { ...state, votes: { ...state.votes, [player]: intent.seat } };
        case 'guess':
          return { ...state, guess: matchesText(intent.text, secret(state).accepted) };
      }
    },
    allAnswered(state) {
      return (
        state.stage !== 'reveal' && state.players.every((id) => view(state, id).impostor.answered)
      );
    },
    continueRound(state) {
      if (state.stage === 'clue') return { ...state, stage: 'discussion' };
      if (state.stage === 'discussion') return { ...state, stage: 'vote' };
      if (state.stage === 'vote' && state.rule === 'lastGuess' && caught(state))
        return { ...state, stage: 'guess' };
      return null;
    },
    onDeadline(state) {
      const impostorWon = !caught(state) || state.guess === true;
      return {
        ...state,
        stage: 'reveal',
        scores: Object.fromEntries(
          state.players.map((id) => [
            id,
            state.scores[id]! + ((id === impostor(state)) === impostorWon ? 1 : 0),
          ]),
        ),
      };
    },
    nextRound(state) {
      return {
        ...state,
        index: state.index + 1,
        stage: 'clue',
        clues: {},
        remarks: {},
        votes: {},
        guess: null,
      };
    },
    getPlayerView: view,
    getResult(state) {
      return state.stage === 'reveal' && state.index + 1 === state.deck.length
        ? { scores: state.scores }
        : null;
    },
  };
}

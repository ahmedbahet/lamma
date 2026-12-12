import { z } from 'zod';
import { normalizeArabic } from '@lamma/localization';
import type { GameModule } from '@lamma/game-engine';
const normalize = (word: string) =>
  normalizeArabic(word).replace(/ة/gu, 'ه').toLocaleLowerCase('en');
export type WordDictionary = { entries(): readonly { word: string; rarity: number }[] };
const action = z.strictObject({ word: z.string().min(1).max(40) });
type State = {
  players: string[];
  letters: string;
  accepted: Record<string, number>;
  submitted: Record<string, string[]>;
  scores: Record<string, number>;
  done: boolean;
  upcoming?: string[];
};
function fits(word: string, letters: string) {
  const remaining = [...letters];
  for (const char of word) {
    const i = remaining.indexOf(char);
    if (i < 0) return false;
    remaining.splice(i, 1);
  }
  return true;
}
function view(s: State, player: string) {
  return {
    letters: s.letters,
    words: s.submitted[player] ?? [],
    scores: s.scores,
    finished: s.done,
  };
}
export function createWordChallenge(
  dictionary: WordDictionary,
  letterSets: readonly string[],
  maxPlayers = 8,
): GameModule<State, unknown, ReturnType<typeof view>> {
  const accepted = Object.fromEntries(
    dictionary.entries().map(({ word, rarity }) => {
      if (!Number.isInteger(rarity) || rarity < 1 || rarity > 5) throw Error('INVALID_DICTIONARY');
      return [normalize(word), rarity];
    }),
  );
  if (!Object.keys(accepted).length || !letterSets.length) throw Error('INVALID_DICTIONARY');
  return {
    id: 'word-challenge',
    version: '1',
    createInitialState(config, players, ctx) {
      if (
        players.length < 2 ||
        players.length > maxPlayers ||
        new Set(players.map((p) => p.id)).size !== players.length
      )
        throw Error('INVALID_SIZE');
      const choose = () => {
        const letters = normalize(letterSets[Math.floor(ctx.random() * letterSets.length)]!);
        if (!Object.keys(accepted).some((word) => fits(word, letters)))
          throw Error('INVALID_LETTERS');
        return letters;
      };
      const letters = choose();
      return {
        players: players.map((p) => p.id),
        letters,
        accepted,
        submitted: Object.fromEntries(players.map((p) => [p.id, []])),
        scores: Object.fromEntries(players.map((p) => [p.id, 0])),
        done: false,
        ...(maxPlayers === 10 && { upcoming: Array.from({ length: config.rounds - 1 }, choose) }),
      };
    },
    validateAction(s, player, raw, ctx) {
      if (ctx.phase !== 'ROUND_ACTIVE' || s.done) return { valid: false, reason: 'WRONG_PHASE' };
      const parsed = action.safeParse(raw);
      if (!parsed.success || !Object.hasOwn(s.submitted, player))
        return { valid: false, reason: 'INVALID' };
      const word = normalize(parsed.data.word);
      return Object.hasOwn(s.accepted, word) &&
        fits(word, s.letters) &&
        !s.submitted[player]!.includes(word)
        ? { valid: true }
        : { valid: false, reason: 'INVALID' };
    },
    applyAction(s, player, raw) {
      const word = normalize(action.parse(raw).word);
      return {
        ...s,
        submitted: { ...s.submitted, [player]: [...s.submitted[player]!, word] },
        scores: { ...s.scores, [player]: s.scores[player]! + [...word].length * s.accepted[word]! },
      };
    },
    onDeadline: (s) => ({ ...s, done: true }),
    nextRound(s) {
      const [letters, ...upcoming] = s.upcoming ?? [];
      if (!letters) return s;
      return {
        ...s,
        letters,
        upcoming,
        done: false,
        submitted: Object.fromEntries(s.players.map((id) => [id, []])),
      };
    },
    getPlayerView: view,
    getResult: (s) => (s.done ? { scores: s.scores } : null),
  };
}

import type { GameModule } from '@lamma/game-engine';
export type Module = GameModule<unknown, unknown, unknown>;
// Only explicit server imports can register a playable version.
const modules = new Map<string, Module>();
export function register(game: Module) {
  const key = JSON.stringify([game.id, game.version]);
  if (modules.has(key)) throw Error('CONFLICT');
  modules.set(key, game);
}
export function resolveGame(id: string, version: string) {
  const game = modules.get(JSON.stringify([id, version]));
  if (!game) throw Error('UNAVAILABLE');
  return game;
}
import { createTrivia, trivia } from './egyptian-trivia';
import { friends } from './who-knows-me';
import { z } from 'zod';
import { createMovies } from './egyptian-movies';
import { createFootball } from './football-quiz';
import { createEmoji } from './guess-emoji';
import { createPhrase } from './finish-the-phrase';
import { createRiddles } from './riddles';
import { p06Slugs } from './p06-fixtures';
import { createBluffMaster } from './bluff-master';
import { bluffPrompt } from './bluff-master/state';
import { socialCatalog, socialPrompt } from './social-content';
import { createMostLikelyTo } from './most-likely-to';
import { createCompatibility } from './compatibility';
import { createTruthOrDare, truthPrompt } from './truth-or-dare';
import { createWouldYouRather, choicePrompt } from './would-you-rather';

import { xo } from './xo';
import { fourInARow } from './four-in-a-row';
import { memoryMatch } from './memory-match';
import { quickReflex } from './quick-reflex';
import { createWordChallenge } from './word-challenge';
import { developmentDictionary, developmentLetterSets } from './word-challenge/fixtures';

import { createEgyptianChallenge, playlistGames } from './egyptian-challenge';
import { questions as triviaFixtures } from './egyptian-trivia/content';
import { createDrawAndGuess } from './draw-and-guess';
import { createSecretImpostor } from './secret-impostor';
import { secretWord } from './party-words';

export const partyCatalog = [
  {
    id: 'draw-and-guess',
    minPlayers: 3,
    maxPlayers: 10,
    minutes: 12,
    guestsAllowed: true,
    ranked: false,
    categories: ['drawing'],
  },
  {
    id: 'secret-impostor',
    minPlayers: 4,
    maxPlayers: 12,
    minutes: 15,
    guestsAllowed: true,
    ranked: false,
    categories: ['social'],
  },
];

export const challengeMeta = {
  id: 'egyptian-challenge',
  minPlayers: 2,
  maxPlayers: 10,
  minutes: 15,
  guestsAllowed: true,
  ranked: false,
  categories: ['playlist'],
};

export const skillCatalog = [
  {
    id: 'xo',
    minPlayers: 2,
    maxPlayers: 2,
    minutes: 3,
    guestsAllowed: true,
    ranked: false,
    categories: ['board'],
  },
  {
    id: 'four-in-a-row',
    minPlayers: 2,
    maxPlayers: 2,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['board'],
  },
  {
    id: 'memory-match',
    minPlayers: 2,
    maxPlayers: 4,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['board'],
  },
  {
    id: 'word-challenge',
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 5,
    guestsAllowed: true,
    ranked: false,
    categories: ['words'],
  },
  {
    id: 'quick-reflex',
    minPlayers: 2,
    maxPlayers: 6,
    minutes: 3,
    guestsAllowed: true,
    ranked: false,
    categories: ['skill'],
  },
];
const word = createWordChallenge(developmentDictionary, developmentLetterSets);
const initialWordState = word.createInitialState;
word.createInitialState = (config, players, ctx) => {
  if (process.env.NODE_ENV === 'production') throw Error('REVIEWED_DICTIONARY_REQUIRED');
  return initialWordState(config, players, ctx);
};
const textQuestion = z.object({
  id: z.string().min(1),
  ar: z.string().min(1),
  en: z.string().min(1),
  accepted: z.array(z.string().min(1)).min(1),
});
const choiceQuestion = z
  .object({
    id: z.string().min(1),
    ar: z.string().min(1),
    en: z.string().min(1),
    category: z.string().min(1),
    difficulty: z.number().int(),
    source: z.string().min(1),
    reviewedAt: z.iso.date().nullable(),
    options: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).length(4),
    key: z.string().min(1),
  })
  .refine(
    (q) => new Set(q.options.map((o) => o.id)).size === 4 && q.options.some((o) => o.id === q.key),
  );
const riddleQuestion = textQuestion.extend({
  hint: z.object({ ar: z.string().min(1), en: z.string().min(1) }),
});
const playlistContent = z.array(
  z.object({ slug: z.enum(playlistGames), content: z.array(z.unknown()) }),
);
const wordSet = z.object({
  letters: z.string().min(1).max(40),
  words: z
    .array(z.object({ word: z.string().min(1).max(40), rarity: z.int().min(1).max(5) }))
    .min(1),
});
function challenge(data: unknown[]) {
  const content = Object.fromEntries(
    playlistContent.parse(data).map((entry) => [entry.slug, entry.content]),
  );
  const production = process.env.NODE_ENV === 'production';
  const wordSets = z.array(wordSet).parse(content['word-challenge'] ?? []);
  const words = wordSets.length
    ? createWordChallenge(
        { entries: () => wordSets.flatMap(({ words }) => words) },
        wordSets.map(({ letters }) => letters),
        10,
      )
    : createWordChallenge(developmentDictionary, developmentLetterSets, 10);
  const initial = words.createInitialState;
  words.createInitialState = (config, players, ctx) => {
    if (production && !wordSets.length) throw Error('REVIEWED_DICTIONARY_REQUIRED');
    return initial(config, players, ctx);
  };
  const { id, ar, en, options, key } = choiceQuestion.shape;
  const approvedTrivia = z
    .object({ id, ar, en, options, key })
    .refine(
      (q) =>
        new Set(q.options.map((o) => o.id)).size === 4 && q.options.some((o) => o.id === q.key),
    );
  return createEgyptianChallenge({
    'egyptian-trivia': createTrivia(
      production ? z.array(approvedTrivia).parse(content['egyptian-trivia'] ?? []) : triviaFixtures,
      true,
    ),
    'guess-emoji': createEmoji(z.array(textQuestion).parse(content['guess-emoji'] ?? []), 10),
    riddles: createRiddles(z.array(riddleQuestion).parse(content.riddles ?? []), 10),
    'would-you-rather': createWouldYouRather(
      z.array(choicePrompt).parse(content['would-you-rather'] ?? []),
    ),
    'word-challenge': words,
  });
}
export function gameWithQuestions(slug: string, data: unknown[]): Module {
  if (slug === challengeMeta.id) return challenge(data);
  if (slug === 'draw-and-guess') return createDrawAndGuess(z.array(secretWord).parse(data));
  if (slug === 'secret-impostor') return createSecretImpostor(z.array(secretWord).parse(data));
  if (slug === 'bluff-master') return createBluffMaster(z.array(bluffPrompt).parse(data));
  if (slug === 'truth-or-dare') return createTruthOrDare(z.array(truthPrompt).parse(data));
  if (slug === 'would-you-rather') return createWouldYouRather(z.array(choicePrompt).parse(data));
  if (slug === 'most-likely-to') return createMostLikelyTo(z.array(socialPrompt).parse(data));
  if (slug === 'compatibility') return createCompatibility(z.array(choicePrompt).parse(data));
  if (slug === 'egyptian-movies') return createMovies(z.array(choiceQuestion).parse(data));
  if (slug === 'football-quiz')
    return createFootball(
      z.array(choiceQuestion.and(z.object({ currentSeason: z.boolean() }))).parse(data),
    );
  if (slug === 'guess-emoji') return createEmoji(z.array(textQuestion).parse(data));
  if (slug === 'finish-the-phrase') return createPhrase(z.array(textQuestion).parse(data));
  if (slug === 'riddles')
    return createRiddles(
      z
        .array(
          textQuestion.extend({ hint: z.object({ ar: z.string().min(1), en: z.string().min(1) }) }),
        )
        .parse(data),
    );
  throw Error('UNAVAILABLE');
}
export const needsQuestions = (slug: string) =>
  slug === challengeMeta.id ||
  (p06Slugs as readonly string[]).includes(slug) ||
  [...socialCatalog, ...partyCatalog].some((game) => game.id === slug);
export const catalog = [
  challengeMeta,
  ...partyCatalog,
  ...skillCatalog,
  ...socialCatalog,
  ...p06Slugs.map((id) => ({
    id,
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 3,
    guestsAllowed: true,
    ranked: false,
    categories: ['questions'],
  })),
  {
    id: friends.id,
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 3,
    guestsAllowed: true,
    ranked: false,
    categories: ['friends'],
  },
  {
    id: trivia.id,
    minPlayers: 2,
    maxPlayers: 8,
    minutes: 3,
    guestsAllowed: true,
    ranked: false,
    categories: ['numbers', 'words', 'logic'],
  },
];
register(gameWithQuestions(challengeMeta.id, []));
register(trivia);
register(friends);
for (const slug of p06Slugs) register(gameWithQuestions(slug, []));
for (const { id } of [...socialCatalog, ...partyCatalog]) register(gameWithQuestions(id, []));

for (const game of [xo, fourInARow, memoryMatch, word, quickReflex]) register(game);

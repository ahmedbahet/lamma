import type { Transaction } from '../src';
import { questions } from '../../game-modules/egyptian-trivia/content';
import { fixtureQuestions, p06Slugs } from '../../game-modules/p06-fixtures';
import { wordFixtures } from '../../game-modules/party-words';
import { challengeMeta, partyCatalog, skillCatalog } from '../../game-modules/registry';
import { socialCatalog } from '../../game-modules/social-content';
import { socialFixtures } from '../../game-modules/social-fixtures';
export const seeds: {
  ar: string;
  en: string;
  options: { id: string; label: string }[];
  correct: string;
}[] = questions.map((q) => ({
  ar: q.ar,
  en: q.en,
  options: q.options,
  correct: q.key,
}));
for (let i = 1; i <= 10; i++) {
  const add = (ar: string, en: string, n: number) => {
    const correct = 'abcd'[seeds.length % 4]!;
    seeds.push({
      ar,
      en,
      options: [...'abcd'].map((id, j) => ({
        id,
        label: String(n + ((j - (seeds.length % 4) + 4) % 4)),
      })),
      correct,
    });
  };
  add(
    `طلبنا ${i} طبق كشري، الطبق بـ٢٥ جنيه. الحساب كام؟`,
    `How much for ${i} koshary orders at 25 pounds each?`,
    25 * i,
  );
  add(
    `في المترو ٣٠ راكب ونزل منهم ${i}. فاضل كام؟`,
    `Of 30 metro passengers, ${i} got off. How many remain?`,
    30 - i,
  );
  add(
    `معاك ${6 * i} برتقالة. كام كيس من ٦ برتقالات؟`,
    `How many bags of six can you fill with ${6 * i} oranges?`,
    i,
  );
  add(
    `المركب مشي ${i * 3} دقيقة ووقف ٥ دقايق. عدّى كام دقيقة؟`,
    `A boat sailed for ${3 * i} minutes then stopped for five. Total minutes?`,
    3 * i + 5,
  );
}
export async function seedGames(tx: Transaction) {
  for (const slug of ['egyptian-trivia', 'who-knows-me']) {
    const { id: definitionId } = await tx.gameDefinition.upsert({
      where: { slug },
      create: { slug, enabled: process.env.NODE_ENV !== 'production' },
      update: {},
    });
    await tx.gameVersion.createMany({
      data: [{ definitionId, version: '1', minPlayers: 2, maxPlayers: 8, guestsAllowed: true }],
      skipDuplicates: true,
    });
    if (slug !== 'egyptian-trivia') continue;
    const created = await tx.questionBank.createManyAndReturn({
      data: seeds.map((_, i) => ({
        definitionId,
        status: 'pending_review',
        category: i < 10 ? 'puzzles' : 'numbers',
        difficulty: 'easy',
        source: 'Lamma original',
        importKey: 'p05-seed-' + i,
      })),
      skipDuplicates: true,
    });
    await tx.questionTranslation.createMany({
      data: created.flatMap((q) => {
        const { ar, en, correct, options } = seeds[Number(q.importKey!.split('-').pop())]!;
        return ['ar-EG', 'en'].map((locale) => ({
          questionId: q.id,
          locale,
          content: {
            prompt: locale === 'en' ? en : ar,
            correct,
            ...Object.fromEntries(options.map((o) => [o.id, o.label])),
          },
        }));
      }),
    });
  }
  for (const { id: slug, minPlayers, maxPlayers, guestsAllowed } of [
    ...skillCatalog,
    challengeMeta,
  ]) {
    const { id: definitionId } = await tx.gameDefinition.upsert({
      where: { slug },
      create: { slug, enabled: process.env.NODE_ENV !== 'production' },
      update: {},
    });
    await tx.gameVersion.createMany({
      data: [{ definitionId, version: '1', minPlayers, maxPlayers, guestsAllowed }],
      skipDuplicates: true,
    });
  }
  for (const { id: slug, minPlayers, maxPlayers, guestsAllowed } of [
    ...p06Slugs.map((id) => ({ id, minPlayers: 2, maxPlayers: 8, guestsAllowed: true })),
    ...socialCatalog,
    ...partyCatalog,
  ]) {
    const { id: definitionId } = await tx.gameDefinition.upsert({
      where: { slug },
      create: { slug, enabled: process.env.NODE_ENV !== 'production' },
      update: {},
    });
    await tx.gameVersion.createMany({
      data: [{ definitionId, version: '1', minPlayers, maxPlayers, guestsAllowed }],
      skipDuplicates: true,
    });
    const legacy = (p06Slugs as readonly string[]).includes(slug);
    const words = partyCatalog.some(({ id }) => id === slug);
    const prefix = legacy ? 'p06-' : `${words ? 'p09' : 'p07'}-${slug}-`;
    const fixtures = legacy
      ? p06Slugs.flatMap((id) => (id === slug ? fixtureQuestions(id) : []))
      : words
        ? wordFixtures
        : socialFixtures(slug);
    const created = await tx.questionBank.createManyAndReturn({
      data: fixtures.map((q) => ({
        definitionId,
        importKey: prefix + q.id,
        status: 'pending_review',
        category: typeof q.category === 'string' ? q.category : 'household',
        difficulty: 'difficulty' in q ? String(q.difficulty) : 'easy',
        source: 'Synthetic test fixture',
      })),
      skipDuplicates: true,
    });
    await tx.questionTranslation.createMany({
      data: created.flatMap((q) =>
        (legacy ? ['ar-EG'] : ['ar-EG', 'en']).map((locale) => ({
          questionId: q.id,
          locale,
          content: fixtures.find((item) => prefix + item.id === q.importKey)!,
        })),
      ),
    });
  }
}

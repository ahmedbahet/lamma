import { expect, it } from 'vitest';
import { initialize } from '@lamma/game-engine';
import { fixtureQuestions, p06Slugs } from '../p06-fixtures';
import { catalog, gameWithQuestions, resolveGame } from '../registry';

it.each(p06Slugs)('registers %s and accepts twenty synthetic fixtures', (slug) => {
  const fixtures = fixtureQuestions(slug);
  expect(fixtures).toHaveLength(20);
  expect(new Set(fixtures.map((q) => q.id)).size).toBe(20);
  expect(catalog.some((item) => item.id === slug)).toBe(true);
  expect(resolveGame(slug, '1').id).toBe(slug);
  const game = gameWithQuestions(slug, fixtures);
  const frame = initialize(
    game,
    { rounds: 2, timerMs: 15000 },
    [{ id: '0' }, { id: '1' }],
    1,
    () => 0,
  );
  expect(game.getPlayerView(frame.state, '0')).not.toHaveProperty('accepted');
  expect(game.getPlayerView(frame.state, '0')).not.toHaveProperty('correct');
});

it('rejects malformed, ambiguous choice content', () => {
  const fixtures = fixtureQuestions('egyptian-movies');
  const first = fixtures[0]!;
  expect(() => gameWithQuestions('egyptian-movies', [{ ...first, key: 'missing' }])).toThrow();
});

import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createFootball, type FootballQuestion } from '..';

const fixtures: FootballQuestion[] = Array.from({ length: 4 }, (_, i) => ({
  id: String(i),
  category: 'fixture',
  difficulty: i,
  ar: 'سؤال تجريبي',
  en: 'Fixture question',
  source: 'test fixture',
  reviewedAt: '2026-01-01',
  currentSeason: i === 3,
  options: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })),
  key: 'a',
}));

it('requires source, review date and a season flag and separates current-season questions', () => {
  expect(() => createFootball([{ ...fixtures[0]!, source: '' }])).toThrow();
  expect(() => createFootball([{ ...fixtures[0]!, reviewedAt: 'invalid' }])).toThrow();
  const players = [{ id: '0' }, { id: '1' }];
  const settings = { rounds: 4, timerMs: 15000 };
  expect(() => initialize(createFootball(fixtures), settings, players, 1, () => 0)).toThrow(
    'INSUFFICIENT_QUESTIONS',
  );
  expect(
    initialize(createFootball(fixtures, true), settings, players, 1, () => 0).state.deck,
  ).toHaveLength(4);
});

it.each([2, 8])('simulates and replays hidden rounds for %i players', (count) => {
  const game = createFootball(fixtures);
  const players = Array.from({ length: count }, (_, i) => ({ id: String(i) }));
  function play() {
    let f = initialize(game, { rounds: 3, timerMs: 15000 }, players, 19, () => 0);
    while (f.phase !== 'MATCH_FINISHED') {
      for (const p of players) {
        const view = game.getPlayerView(f.state, p.id);
        expect(view).not.toHaveProperty('source');
        if (!f.state.revealed) expect(view).not.toHaveProperty('correct');
      }
      if (f.phase === 'ROUND_ACTIVE')
        for (const p of players)
          f = submit(
            game,
            f,
            {
              actionId: p.id + f.round,
              playerId: p.id,
              stateVersion: f.stateVersion,
              action: { option: 'a' },
            },
            new Set(),
            () => f.deadline! - 1,
          );
      f = tick(game, f, () => f.deadline!);
    }
    expect(game.getResult(f.state)?.scores['0']).toBe(300);
    return f;
  }
  expect(play()).toEqual(play());
});

it('rejects invalid intents and replays from a snapshot', () => {
  const game = createFootball(fixtures);
  const initial = initialize(
    game,
    { rounds: 3, timerMs: 15000 },
    [{ id: '0' }, { id: '1' }],
    1,
    () => 0,
  );
  const action = { playerId: '0', actionId: 'x', stateVersion: 0, action: { option: 'a' } };
  expect(() => submit(game, initial, action, new Set(), () => 0)).toThrow('WRONG_PHASE');
  const snapshot = tick(game, initial, () => initial.deadline!);
  const valid = { ...action, stateVersion: snapshot.stateVersion };
  expect(() => submit(game, snapshot, { ...valid, playerId: 'x' }, new Set(), () => 4000)).toThrow(
    'FORBIDDEN',
  );
  expect(() => submit(game, snapshot, valid, new Set(['x']), () => 4000)).toThrow('DUPLICATE');
  expect(() => submit(game, snapshot, action, new Set(), () => 4000)).toThrow('STALE');
  expect(() => submit(game, snapshot, valid, new Set(), () => snapshot.deadline!)).toThrow('LATE');
  expect(() =>
    submit(game, snapshot, { ...valid, action: { option: 'bad' } }, new Set(), () => 4000),
  ).toThrow('INVALID');
  const live = submit(game, snapshot, valid, new Set(), () => 4000);
  expect(() =>
    submit(game, live, { ...valid, stateVersion: live.stateVersion }, new Set(), () => 4000),
  ).toThrow('TURN');
  expect(submit(game, structuredClone(snapshot), valid, new Set(), () => 4000)).toEqual(live);
});

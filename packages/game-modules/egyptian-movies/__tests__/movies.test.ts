import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createMovies } from '..';
import type { MovieQuestion } from '../state';

const fixtures: MovieQuestion[] = Array.from({ length: 4 }, (_, i) => ({
  id: String(i),
  category: i < 3 ? 'actors' : 'periods',
  difficulty: 3 - i,
  ar: 'سؤال تجريبي',
  en: 'Fixture question',
  source: 'test fixture',
  reviewedAt: '2026-01-01',
  options: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })),
  key: 'a',
}));
const game = createMovies(fixtures);
const settings = { rounds: 3, timerMs: 15000, categories: ['actors'] };

it.each([2, 8])('plays and replays private rounds with %i players', (count) => {
  const players = Array.from({ length: count }, (_, i) => ({ id: String(i) }));
  function run() {
    let frame = initialize(game, settings, players, 42, () => 0);
    expect(frame.state.deck.map((q) => q.difficulty)).toEqual([1, 2, 3]);
    while (frame.phase !== 'MATCH_FINISHED') {
      const deadline = frame.deadline!;
      for (const p of players) {
        const v = game.getPlayerView(frame.state, p.id);
        expect(v).not.toHaveProperty('key');
        expect(v).not.toHaveProperty('source');
        if (!frame.state.revealed) expect(v).not.toHaveProperty('correct');
      }
      if (frame.phase === 'ROUND_ACTIVE') {
        for (const p of players)
          frame = submit(
            game,
            frame,
            {
              playerId: p.id,
              actionId: p.id + frame.round,
              stateVersion: frame.stateVersion,
              action: { option: 'a' },
            },
            new Set(),
            () => deadline - 1,
          );
      }
      frame = tick(game, frame, () => frame.deadline!);
    }
    expect(game.getResult(frame.state)?.scores['0']).toBe(300);
    return frame;
  }
  expect(run()).toEqual(run());
});

it('enforces engine and game action rules', () => {
  const players = [{ id: '0' }, { id: '1' }];
  const start = initialize(game, settings, players, 42, () => 0);
  const action = { playerId: '0', actionId: 'x', stateVersion: 0, action: { option: 'a' } };
  expect(() => submit(game, start, action, new Set(), () => 0)).toThrow('WRONG_PHASE');
  const active = tick(game, start, () => start.deadline!);
  const valid = { ...action, stateVersion: active.stateVersion };
  expect(() =>
    submit(game, active, { ...valid, playerId: 'outside' }, new Set(), () => 3001),
  ).toThrow('FORBIDDEN');
  expect(() => submit(game, active, valid, new Set(['x']), () => 3001)).toThrow('DUPLICATE');
  expect(() => submit(game, active, action, new Set(), () => 3001)).toThrow('STALE');
  expect(() => submit(game, active, valid, new Set(), () => active.deadline!)).toThrow('LATE');
  expect(() =>
    submit(game, active, { ...valid, action: { option: 'unknown' } }, new Set(), () => 3001),
  ).toThrow('INVALID');
  const sent = submit(game, active, valid, new Set(), () => 3001);
  expect(() =>
    submit(game, sent, { ...valid, stateVersion: sent.stateVersion }, new Set(), () => 3001),
  ).toThrow('TURN');
  expect(() =>
    initialize(game, { ...settings, categories: ['missing'] }, players, 1, () => 0),
  ).toThrow('INSUFFICIENT_QUESTIONS');
});

it('rebuilds the same frame from a snapshot and subsequent actions', () => {
  const players = [{ id: '0' }, { id: '1' }];
  const initial = initialize(game, settings, players, 17, () => 0);
  const snapshot = tick(game, initial, () => initial.deadline!);
  const intent = {
    playerId: '0',
    actionId: 'one',
    stateVersion: snapshot.stateVersion,
    action: { option: 'a' },
  };
  const live = submit(game, snapshot, intent, new Set(), () => 4000);
  const resolved = tick(game, live, () => live.deadline!);
  const replay = submit(game, structuredClone(snapshot), intent, new Set(), () => 4000);
  expect(tick(game, replay, () => replay.deadline!)).toEqual(resolved);
});

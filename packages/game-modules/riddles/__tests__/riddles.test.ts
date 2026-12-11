import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createRiddles } from '..';
const game = createRiddles(
  Array.from({ length: 3 }, (_, i) => ({
    id: String(i),
    ar: 'لغز تجريبي',
    en: 'Fixture riddle',
    accepted: ['قمر', 'moon', '2amar'],
    hint: { ar: 'تلميح', en: 'hint' },
  })),
);
it('reveals a hint only to its requester and halves their correct score', () => {
  let f = initialize(game, { rounds: 1, timerMs: 15000 }, [{ id: '0' }, { id: '1' }], 1, () => 0);
  f = tick(game, f, () => f.deadline!);
  f = submit(
    game,
    f,
    { playerId: '0', actionId: 'hint', stateVersion: f.stateVersion, action: { hint: true } },
    new Set(),
    () => 4000,
  );
  expect(game.getPlayerView(f.state, '0')).toHaveProperty('hint');
  expect(game.getPlayerView(f.state, '1')).not.toHaveProperty('hint');
  expect(() =>
    submit(
      game,
      f,
      { playerId: '0', actionId: 'another', stateVersion: f.stateVersion, action: { hint: true } },
      new Set(),
      () => 4000,
    ),
  ).toThrow('TURN');
  for (const id of ['0', '1'])
    f = submit(
      game,
      f,
      {
        playerId: id,
        actionId: 'answer' + id,
        stateVersion: f.stateVersion,
        action: { text: 'moon' },
      },
      new Set(),
      () => 4001,
    );
  f = tick(game, f, () => f.deadline!);
  expect(f.state.scores).toEqual({ '0': 50, '1': 100 });
});
it.each(['قَمَر', 'MOON', '2amar'])('accepts listed variant %s', (text) => {
  let f = initialize(game, { rounds: 1, timerMs: 15000 }, [{ id: '0' }, { id: '1' }], 1, () => 0);
  f = tick(game, f, () => f.deadline!);
  f = submit(
    game,
    f,
    { playerId: '0', actionId: 'a', stateVersion: f.stateVersion, action: { text } },
    new Set(),
    () => 4000,
  );
  expect(game.getPlayerView(f.state, '1')).not.toHaveProperty('correct');
  f = tick(game, f, () => f.deadline!);
  expect(f.state.scores['0']).toBe(100);
});
it.each([2, 8])('simulates %i players deterministically', (n) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  function run() {
    let f = initialize(game, { rounds: 3, timerMs: 15000 }, players, 42, () => 0);
    while (f.phase !== 'MATCH_FINISHED') {
      for (const p of players)
        if (!f.state.revealed)
          expect(game.getPlayerView(f.state, p.id)).not.toHaveProperty('correct');
      if (f.phase === 'ROUND_ACTIVE')
        for (const p of players)
          f = submit(
            game,
            f,
            {
              playerId: p.id,
              actionId: p.id + f.round,
              stateVersion: f.stateVersion,
              action: { text: 'moon' },
            },
            new Set(),
            () => f.deadline! - 1,
          );
      f = tick(game, f, () => f.deadline!);
    }
    expect(game.getResult(f.state)?.scores['0']).toBe(300);
    return f;
  }
  expect(run()).toEqual(run());
});
it('rejects invalid intents and replays from a snapshot', () => {
  const initial = initialize(
    game,
    { rounds: 3, timerMs: 15000 },
    [{ id: '0' }, { id: '1' }],
    1,
    () => 0,
  );
  const action = { playerId: '0', actionId: 'x', stateVersion: 0, action: { text: 'moon' } };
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
    submit(game, snapshot, { ...valid, action: { text: '' } }, new Set(), () => 4000),
  ).toThrow('INVALID');
  const live = submit(game, snapshot, valid, new Set(), () => 4000);
  expect(() =>
    submit(game, live, { ...valid, stateVersion: live.stateVersion }, new Set(), () => 4000),
  ).toThrow('TURN');
  expect(submit(game, structuredClone(snapshot), valid, new Set(), () => 4000)).toEqual(live);
});

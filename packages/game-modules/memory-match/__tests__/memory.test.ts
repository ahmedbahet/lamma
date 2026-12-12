import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { memoryMatch as game } from '../index';
function setup(count: number) {
  return tick(
    game,
    initialize(
      game,
      { rounds: 1, timerMs: 60000 },
      Array.from({ length: count }, (_, i) => ({ id: String(i) })),
      9,
      () => 0,
    ),
    () => 3000,
  );
}
function simulate(count: number) {
  let frame = setup(count);
  let i = 0;
  const initial = structuredClone(frame);
  function send(action: unknown) {
    const playerId = frame.state.players[frame.state.turn]!;
    frame = submit(
      game,
      frame,
      { actionId: String(i++), stateVersion: frame.stateVersion, playerId, action },
      new Set(),
      () => 3001 + i,
    );
  }
  for (let tile = 0; tile < 16; tile++) {
    if (frame.state.matched.includes(tile)) continue;
    const pair = frame.state.board.findIndex(
      (value, index) => index !== tile && value === frame.state.board[tile],
    );
    send({ op: 'flip', tile });
    send({ op: 'flip', tile: pair });
    for (const player of frame.state.players)
      for (const [index, visible] of game.getPlayerView(frame.state, player).tiles.entries())
        if (!frame.state.revealed.includes(index) && !frame.state.matched.includes(index))
          expect(visible.value).toBeNull();
    send({ op: 'continue' });
  }
  return { initial, frame };
}
describe('memory match', () => {
  it.each([2, 4])('simulates and replays a match with %i players', (count) => {
    const a = simulate(count),
      b = simulate(count);
    expect(a.frame).toEqual(b.frame);
    expect(game.getResult(a.frame.state)?.scores['0']).toBe(8);
    for (const player of a.initial.state.players)
      expect(
        game.getPlayerView(a.initial.state, player).tiles.every((tile) => tile.value === null),
      ).toBe(true);
  });
  it('hides mismatched tiles again and passes the turn', () => {
    let frame = setup(2);
    const second = frame.state.board.findIndex((value) => value !== frame.state.board[0]);
    for (const [i, action] of [
      { op: 'flip', tile: 0 },
      { op: 'flip', tile: second },
      { op: 'continue' },
    ].entries()) {
      frame = submit(
        game,
        frame,
        { actionId: String(i), stateVersion: frame.stateVersion, playerId: '0', action },
        new Set(),
        () => 3001 + i,
      );
    }
    expect(frame.state.turn).toBe(1);
    expect(game.getPlayerView(frame.state, '1').tiles.every((tile) => tile.value === null)).toBe(
      true,
    );
  });
  it('rejects malformed, duplicate, wrong-turn, stale, late and nonmember actions', () => {
    const frame = setup(2);
    const intent = {
      actionId: 'x',
      stateVersion: frame.stateVersion,
      playerId: '0',
      action: { op: 'flip', tile: 0 },
    };
    expect(() => submit(game, frame, { ...intent, playerId: '1' }, new Set(), () => 3001)).toThrow(
      'TURN',
    );
    expect(() =>
      submit(game, frame, { ...intent, playerId: 'outsider' }, new Set(), () => 3001),
    ).toThrow('FORBIDDEN');
    expect(() =>
      submit(game, frame, { ...intent, action: { op: 'continue' } }, new Set(), () => 3001),
    ).toThrow('INVALID');
    expect(() =>
      submit(game, frame, { ...intent, stateVersion: 0 }, new Set(), () => 3001),
    ).toThrow('STALE');
    expect(() => submit(game, frame, intent, new Set(['x']), () => 3001)).toThrow('DUPLICATE');
    expect(() => submit(game, frame, intent, new Set(), () => 63000)).toThrow('LATE');
    const next = submit(game, frame, intent, new Set(), () => 3001);
    expect(() =>
      submit(
        game,
        next,
        { ...intent, actionId: 'y', stateVersion: next.stateVersion },
        new Set(),
        () => 3002,
      ),
    ).toThrow('INVALID');
  });
});

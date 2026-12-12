import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { fourInARow as game } from '../index';
const setup = () =>
  tick(
    game,
    initialize(game, { rounds: 1, timerMs: 60000 }, [{ id: 'a' }, { id: 'b' }], 7, () => 0),
    () => 3000,
  );
function play(columns: number[]) {
  let frame = setup();
  columns.forEach((column, i) => {
    frame = submit(
      game,
      frame,
      {
        actionId: String(i),
        stateVersion: frame.stateVersion,
        playerId: i % 2 ? 'b' : 'a',
        action: { column },
      },
      new Set(),
      () => 3001 + i,
    );
  });
  return frame;
}
describe('four in a row', () => {
  it.each([
    [1, 2, 0, 5, 3, 3, 1, 0, 0, 0, 3, 4, 2, 6, 6, 0, 1, 4, 4, 2, 2, 6, 1],
    [6, 0, 2, 1, 0, 6, 5, 6, 2, 6, 2, 1, 1, 2, 2, 5, 6, 5, 6, 2, 0, 5, 3, 4, 5, 1, 1, 1, 5, 3, 0],
    [6, 6, 4, 6, 2, 0, 2, 4, 5, 2, 6, 6, 4, 1, 3],
    [5, 5, 2, 0, 2, 2, 2, 1, 6, 5, 3, 6, 6, 4, 5, 6, 0, 2, 4, 1, 3, 2, 1, 3, 4],
  ])('detects each winning direction %#', (...moves) => {
    const frame = play(moves);
    expect(game.getResult(frame.state)?.scores.a).toBe(1);
    expect(play(moves)).toEqual(frame);
  });
  it('draws on a full board', () => {
    const frame = play([
      0, 6, 3, 0, 5, 5, 1, 1, 6, 2, 3, 0, 5, 6, 1, 2, 5, 1, 5, 5, 4, 3, 0, 4, 3, 4, 2, 3, 1, 3, 1,
      6, 6, 0, 2, 4, 4, 6, 4, 0, 2, 2,
    ]);
    expect(game.getResult(frame.state)?.scores).toEqual({ a: 0, b: 0 });
  });
  it('enforces gravity and rejects invalid actions', () => {
    const frame = play([0, 0, 0, 0, 0, 0]);
    expect(frame.state.board.filter(Boolean)).toHaveLength(6);
    const intent = {
      actionId: 'x',
      stateVersion: frame.stateVersion,
      playerId: 'a',
      action: { column: 0 },
    };
    expect(() => submit(game, frame, intent, new Set(), () => 3009)).toThrow('INVALID');
    expect(() =>
      submit(game, frame, { ...intent, action: { column: 7 } }, new Set(), () => 3009),
    ).toThrow('INVALID');
    expect(() => submit(game, frame, { ...intent, playerId: 'b' }, new Set(), () => 3009)).toThrow(
      'TURN',
    );
    expect(() =>
      submit(game, frame, { ...intent, stateVersion: 0 }, new Set(), () => 3009),
    ).toThrow('STALE');
    expect(() => submit(game, frame, intent, new Set(['x']), () => 3009)).toThrow('DUPLICATE');
    expect(() => submit(game, frame, intent, new Set(), () => 63000)).toThrow('LATE');
    for (const id of ['a', 'b'])
      expect(Object.keys(game.getPlayerView(frame.state, id)).sort()).toEqual([
        'board',
        'finished',
        'turn',
        'winner',
      ]);
  });
});

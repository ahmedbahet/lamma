import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { xo } from '../index';

const setup = () =>
  tick(
    xo,
    initialize(xo, { rounds: 1, timerMs: 60000 }, [{ id: 'a' }, { id: 'b' }], 7, () => 0),
    () => 3000,
  );
function play(cells: number[]) {
  let frame = setup();
  cells.forEach((cell, i) => {
    frame = submit(
      xo,
      frame,
      {
        actionId: String(i),
        stateVersion: frame.stateVersion,
        playerId: i % 2 ? 'b' : 'a',
        action: { cell },
      },
      new Set(),
      () => 3001 + i,
    );
  });
  return frame;
}
describe('xo', () => {
  it('finishes on a winning line and replays deterministically', () => {
    const frame = play([0, 3, 1, 4, 2]);
    expect(xo.getResult(frame.state)?.scores).toEqual({ a: 1, b: 0 });
    expect(play([0, 3, 1, 4, 2])).toEqual(frame);
    expect(xo.getPlayerView(frame.state, 'b').winner).toBe('a');
  });
  it.each([
    [0, 3, 1, 4, 2],
    [3, 0, 4, 1, 5],
    [6, 0, 7, 1, 8],
    [0, 1, 3, 2, 6],
    [1, 0, 4, 2, 7],
    [2, 0, 5, 1, 8],
    [0, 1, 4, 2, 8],
    [2, 0, 4, 1, 6],
  ])('recognizes every winning line %#', (...cells) => {
    expect(xo.getResult(play(cells).state)?.scores.a).toBe(1);
  });
  it('marks a timeout unscored and exposes no hidden state to either player', () => {
    const frame = setup();
    for (const id of ['a', 'b'])
      expect(Object.keys(xo.getPlayerView(frame.state, id)).sort()).toEqual([
        'board',
        'finished',
        'turn',
        'winner',
      ]);
    const expired = tick(xo, frame, () => 63000);
    expect(xo.getResult(expired.state)?.unscored).toBe(true);
  });
  it('recognizes a full-board draw', () => {
    expect(xo.getResult(play([0, 1, 2, 4, 3, 5, 7, 6, 8]).state)?.scores).toEqual({ a: 0, b: 0 });
  });
  it('rejects wrong turn, occupied cells, malformed moves, stale, duplicate and late actions', () => {
    const frame = play([0]);
    const intent = {
      actionId: 'x',
      stateVersion: frame.stateVersion,
      playerId: 'b',
      action: { cell: 0 },
    };
    expect(() => submit(xo, frame, intent, new Set(), () => 3004)).toThrow('INVALID');
    expect(() => submit(xo, frame, { ...intent, playerId: 'a' }, new Set(), () => 3004)).toThrow(
      'TURN',
    );
    expect(() =>
      submit(xo, frame, { ...intent, action: { cell: 9 } }, new Set(), () => 3004),
    ).toThrow('INVALID');
    expect(() => submit(xo, frame, { ...intent, stateVersion: 0 }, new Set(), () => 3004)).toThrow(
      'STALE',
    );
    expect(() => submit(xo, frame, intent, new Set(['x']), () => 3004)).toThrow('DUPLICATE');
    expect(() => submit(xo, frame, intent, new Set(), () => 63000)).toThrow('LATE');
  });
});

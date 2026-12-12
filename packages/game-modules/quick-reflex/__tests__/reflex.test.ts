import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { quickReflex as game } from '../index';
function setup(count: number) {
  return tick(
    game,
    initialize(
      game,
      { rounds: 1, timerMs: 5000 },
      Array.from({ length: count }, (_, i) => ({ id: String(i) })),
      5,
      () => 0,
    ),
    () => 3000,
  );
}
function play(count: number) {
  let frame = setup(count);
  const initial = structuredClone(frame);
  const due = frame.deadline!;
  frame = tick(game, frame, () => due);
  for (let i = 0; i < count; i++)
    frame = submit(
      game,
      frame,
      {
        actionId: String(i),
        stateVersion: frame.stateVersion,
        playerId: String(i),
        action: { op: 'respond' },
      },
      new Set(),
      () => due + 200 + i,
    );
  return { initial, frame };
}
describe('quick reflex', () => {
  it.each([2, 6])('hides the future cue and replays a %i player match', (count) => {
    const { initial, frame } = play(count);
    expect(frame).toEqual(play(count).frame);
    expect(game.publicDeadline!(initial.state, initial.deadline)).toBeNull();
    for (const p of initial.state.players)
      expect(game.getPlayerView(initial.state, p)).toEqual({
        cue: null,
        responded: false,
        finished: false,
      });
    expect(game.getResult(frame.state)?.scores['0']).toBe(9900);
  });
  it('rejects early, stale, duplicate, late, nonmember and repeated responses', () => {
    let frame = setup(2);
    const early = {
      actionId: 'a',
      stateVersion: frame.stateVersion,
      playerId: '0',
      action: { op: 'respond' },
    };
    expect(() => submit(game, frame, early, new Set(), () => 3001)).toThrow('WRONG_PHASE');
    const due = frame.deadline!;
    frame = tick(game, frame, () => due);
    const intent = { ...early, stateVersion: frame.stateVersion };
    expect(() =>
      submit(game, frame, { ...intent, playerId: 'stranger' }, new Set(), () => due + 1),
    ).toThrow('FORBIDDEN');
    expect(() =>
      submit(game, frame, { ...intent, stateVersion: 0 }, new Set(), () => due + 1),
    ).toThrow('STALE');
    expect(() => submit(game, frame, intent, new Set(['a']), () => due + 1)).toThrow('DUPLICATE');
    expect(() => submit(game, frame, intent, new Set(), () => due + 5000)).toThrow('LATE');
    const next = submit(game, frame, intent, new Set(), () => due + 1);
    expect(() =>
      submit(
        game,
        next,
        { ...intent, actionId: 'b', stateVersion: next.stateVersion },
        new Set(),
        () => due + 2,
      ),
    ).toThrow('TURN');
  });
});

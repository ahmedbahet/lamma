import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createWordChallenge } from '../index';
const game = createWordChallenge(
  {
    entries: () => [
      { word: 'كتاب', rarity: 2 },
      { word: 'كتب', rarity: 1 },
      { word: 'باب', rarity: 3 },
    ],
  },
  ['كتاب'],
);
function setup(count: number) {
  return tick(
    game,
    initialize(
      game,
      { rounds: 1, timerMs: 1000 },
      Array.from({ length: count }, (_, i) => ({ id: String(i) })),
      1,
      () => 0,
    ),
    () => 3000,
  );
}
describe('word challenge', () => {
  it.each([2, 8])('scores normalized answers and replays with %i players', (count) => {
    function play() {
      let frame = setup(count);
      for (let i = 0; i < count; i++)
        frame = submit(
          game,
          frame,
          {
            actionId: String(i),
            stateVersion: frame.stateVersion,
            playerId: String(i),
            action: { word: 'كِتَاب' },
          },
          new Set(),
          () => 3001 + i,
        );
      return tick(game, frame, () => 4000);
    }
    const frame = play();
    expect(frame).toEqual(play());
    expect(game.getResult(frame.state)?.scores['0']).toBe(8);
    expect(game.getPlayerView(frame.state, '0')).not.toHaveProperty('accepted');
  });
  it('rejects duplicate words, missing letters and engine invalid actions', () => {
    const frame = setup(2);
    const intent = {
      actionId: 'a',
      stateVersion: frame.stateVersion,
      playerId: '0',
      action: { word: 'كتاب' },
    };
    expect(() =>
      submit(game, frame, { ...intent, action: { word: 'باب' } }, new Set(), () => 3001),
    ).toThrow('INVALID');
    expect(() =>
      submit(game, frame, { ...intent, playerId: 'stranger' }, new Set(), () => 3001),
    ).toThrow('FORBIDDEN');
    expect(() =>
      submit(game, frame, { ...intent, stateVersion: 0 }, new Set(), () => 3001),
    ).toThrow('STALE');
    expect(() => submit(game, frame, intent, new Set(['a']), () => 3001)).toThrow('DUPLICATE');
    expect(() => submit(game, frame, intent, new Set(), () => 4000)).toThrow('LATE');
    const next = submit(game, frame, intent, new Set(), () => 3001);
    expect(() =>
      submit(
        game,
        next,
        { ...intent, actionId: 'b', stateVersion: next.stateVersion, action: { word: 'كِتَاب' } },
        new Set(),
        () => 3002,
      ),
    ).toThrow('INVALID');
  });
});

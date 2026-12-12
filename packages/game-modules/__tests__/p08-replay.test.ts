import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { resolveGame } from '../registry';
const players = [{ id: 'a' }, { id: 'b' }];
const scenarios = [
  { slug: 'xo', first: { cell: 0 }, second: { cell: 1 }, secondPlayer: 'b' },
  { slug: 'four-in-a-row', first: { column: 0 }, second: { column: 1 }, secondPlayer: 'b' },
  {
    slug: 'memory-match',
    first: { op: 'flip', tile: 0 },
    second: { op: 'flip', tile: 1 },
    secondPlayer: 'a',
  },
  { slug: 'word-challenge', first: { word: 'كتاب' }, second: { word: 'كتب' }, secondPlayer: 'a' },
  { slug: 'quick-reflex', first: { op: 'respond' }, second: { op: 'respond' }, secondPlayer: 'b' },
];
describe('skill match snapshot recovery', () => {
  it.each(scenarios)(
    '$slug replays an action from a snapshot',
    ({ slug, first, second, secondPlayer }) => {
      const game = resolveGame(slug, '1');
      let frame = tick(
        game,
        initialize(game, { rounds: 1, timerMs: 60000 }, players, 7, () => 0),
        () => 3000,
      );
      let now = 3001;
      if (slug === 'quick-reflex') {
        now = frame.deadline!;
        frame = tick(game, frame, () => now);
        now++;
      }
      frame = submit(
        game,
        frame,
        { actionId: 'first', stateVersion: frame.stateVersion, playerId: 'a', action: first },
        new Set(),
        () => now,
      );
      const snapshot = structuredClone(frame);
      const tail = {
        actionId: 'second',
        stateVersion: frame.stateVersion,
        playerId: secondPlayer,
        action: second,
      };
      expect(submit(game, snapshot, tail, new Set(), () => now + 1)).toEqual(
        submit(game, frame, tail, new Set(), () => now + 1),
      );
    },
  );
});

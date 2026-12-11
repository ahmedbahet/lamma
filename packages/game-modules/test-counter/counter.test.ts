import { it, expect } from 'vitest';
import { counter } from './index';
import { initialize, submit, tick, transition } from '@lamma/game-engine';
it.each([2, 4])('runs every phase at %i players without leaking state', (n) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  let frame = initialize(counter, { timerMs: 5000, rounds: 2 }, players, 11, () => 0);
  function inspect() {
    for (const p of players)
      expect(Object.keys(counter.getPlayerView(frame.state, p.id)).sort()).toEqual([
        'count',
        'turn',
      ]);
  }
  inspect();
  for (let i = 0; i < 2; i++) {
    frame = tick(counter, frame, () => frame.deadline!);
    inspect();
    const snapshot = structuredClone(frame);
    const intents = players.map((p, j) => ({
      playerId: p.id,
      actionId: i + '-' + j,
      stateVersion: snapshot.stateVersion + j,
      action: { op: 'increment' },
    }));
    const play = (s: typeof frame, a: (typeof intents)[number]) =>
      submit(counter, s, a, new Set(), () => s.deadline! - 100);
    expect(() => play(frame, { ...intents[0]!, playerId: '1' })).toThrow('TURN');
    expect(() => play(frame, { ...intents[0]!, action: { op: 'cheat' } })).toThrow('INVALID');
    for (const a of intents) {
      frame = play(frame, a);
      inspect();
    }
    expect(intents.reduce(play, snapshot)).toEqual(frame);
    for (let j = 0; j < 3; j++) {
      frame = tick(counter, frame, () => frame.deadline!);
      inspect();
    }
  }
  expect(frame.phase).toBe('MATCH_FINISHED');
  expect(Object.values(counter.getResult(frame.state)!.scores)).toEqual(players.map(() => 2));
  for (const phase of ['RESULTS_PERSISTED', 'CLOSED'] as const) {
    frame = { ...frame, ...transition(frame, phase) };
    inspect();
  }
});

import { it, expect } from 'vitest';
import { initialize, tick, submit } from '@lamma/game-engine';
import { trivia as g } from '..';
import { points } from '../scoring';
it.each([2, 8])('replays ten private rounds with %i seats', (n) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  function run() {
    let f = initialize(g, { rounds: 10, timerMs: 15000 }, players, 42, () => 0);
    const seen = new Set<string>();
    while (f.phase !== 'MATCH_FINISHED') {
      const time = f.deadline!;
      if (f.phase === 'ROUND_ACTIVE') {
        const q = f.state.deck[f.round - 1]!;
        seen.add(q.id);
        for (const { id } of players) {
          const send = (option: string) =>
            submit(
              g,
              f,
              {
                playerId: id,
                actionId: id + f.round,
                stateVersion: f.stateVersion,
                action: { option },
              },
              new Set(),
              () => time - 8000,
            );
          expect(() => send('invalid')).toThrow('INVALID');
          f = send(q.key);
          if (id === '0') expect(() => send(q.key)).toThrow('TURN');
          for (const p of players)
            expect(g.getPlayerView(f.state, p.id)).toEqual({
              ar: q.ar,
              en: q.en,
              options: q.options,
              answered: !!f.state.answers[p.id],
              scores: Object.fromEntries(players.map((p) => [p.id, 126 * (f.round - 1)])),
            });
        }
      }
      f = tick(g, f, () => time);
    }
    expect(seen.size).toBe(10);
    expect(g.getResult(f.state)?.scores['0']).toBe(1260);
    return f;
  }
  expect(run()).toEqual(run());
});
it('supports accuracy only and caps speed', () => {
  expect(points(8000, 15000, true)).toBe(100);
  expect(points(15000, 15000, false)).toBe(150);
});

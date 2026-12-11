import { it, expect } from 'vitest';
import { initialize, tick, submit } from '@lamma/game-engine';
import { friends as g } from '..';
it.each([2, 8])('rotates and replays private predictions for %i seats', (n) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  function run() {
    let f = initialize(g, { rounds: n, timerMs: 15000 }, players, 42, () => 0);
    while (f.phase !== 'MATCH_FINISHED') {
      const time = f.deadline!;
      if (f.phase === 'ROUND_ACTIVE') {
        for (const { id } of players) {
          const send = (action: unknown) =>
            submit(
              g,
              f,
              { playerId: id, actionId: id + f.round, stateVersion: f.stateVersion, action },
              new Set(),
              () => time - 8000,
            );
          expect(() => send({ skip: false })).toThrow('INVALID');
          f = send(f.round === 1 ? { skip: true } : { option: 'a' });
          for (const p of players) {
            const v = g.getPlayerView(f.state, p.id);
            expect(v.subject).toBe(String(f.round - 1));
            expect(Object.keys(v).sort()).toEqual([
              'answered',
              'ar',
              'en',
              'options',
              'scores',
              'subject',
            ]);
          }
          if (f.round === 1) break;
          if (id === '0') expect(() => send({ skip: true })).toThrow('TURN');
        }
      }
      f = tick(g, f, () => time);
      if (f.phase === 'ROUND_RESULTS')
        expect(g.getPlayerView(f.state, '0').correct).toBe(f.round === 1 ? null : 'a');
    }
    expect(g.getResult(f.state)?.scores['0']).toBe((n - 1) * 100);
    expect(g.getResult(f.state)?.scores['1']).toBe((n - 2) * 100);
    return f;
  }
  expect(run()).toEqual(run());
});

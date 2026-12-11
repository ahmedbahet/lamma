import { expect, it } from 'vitest';
import { initialize, submit, tick, transition, type GameModule } from './index';
const game: GameModule<number, string, number> = {
  id: 'fixture',
  version: '1',
  createInitialState: (_, __, ctx) => ctx.random(),
  validateAction: (_, id, a) =>
    id !== 'a'
      ? { valid: false, reason: 'TURN' }
      : a === 'play'
        ? { valid: true }
        : { valid: false, reason: 'INVALID' },
  applyAction: (_, __, ___, ctx) => ctx.random(),
  onDeadline: (s) => s,
  getPlayerView: (s) => s,
  getResult: () => null,
};
const initial = () =>
  initialize(game, { rounds: 2, timerMs: 100 }, [{ id: 'a' }, { id: 'b' }], 10, () => 0);
const live = tick(game, initial(), () => 3000);
const action = { playerId: 'a', actionId: 'x', stateVersion: 1, action: 'play' };
it.each([
  ['DUPLICATE', {}, 3001, ['x']],
  ['STALE', { stateVersion: 0 }, 3001, []],
  ['LATE', {}, 3100, []],
  ['TURN', { playerId: 'b' }, 3001, []],
  ['INVALID', { action: '?' }, 3001, []],
  ['FORBIDDEN', { playerId: 'c' }, 3001, []],
] as const)('rejects %s', (code, patch, time, ids) => {
  expect(() =>
    submit(game, live, { ...action, ...patch }, new Set<string>(ids), () => time),
  ).toThrow(code);
});
it('uses authoritative phases, clock and replayable RNG', () => {
  expect(() => submit(game, initial(), { ...action, stateVersion: 0 }, new Set(), () => 1)).toThrow(
    'WRONG_PHASE',
  );
  expect(() => tick(game, live, () => 3099)).toThrow('NOT_DUE');
  const run = () => submit(game, live, action, new Set(), () => 3001);
  expect(run()).toEqual(run());
  expect(run().stateVersion).toBe(2);
  expect(run().state).not.toBe(live.state);
  const loop = [3100, 3100, 4600].reduce((f, t) => tick(game, f, () => t), live);
  expect(loop).toMatchObject({ round: 2, phase: 'COUNTDOWN' });
  const recovering = transition(live, 'RECOVERING');
  expect(() => transition(recovering, 'MATCH_FINISHED')).toThrow();
  expect(transition(recovering, 'ROUND_ACTIVE').phase).toBe(live.phase);
  expect(transition(transition(live, 'CANCELLED'), 'CLOSED').phase).toBe('CLOSED');
});

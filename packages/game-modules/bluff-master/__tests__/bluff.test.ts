import { describe, expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createBluffMaster } from '..';

const game = createBluffMaster([
  {
    id: 'key',
    category: 'social',
    ar: 'فين المفتاح؟',
    en: 'Where is the key?',
    answer: { ar: 'ساعة رملية', en: 'Hourglass' },
    accepted: ['in an hourglass'],
  },
]);
const start = (size: number) =>
  tick(
    game,
    initialize(
      game,
      { rounds: 1, timerMs: 1000 },
      Array.from({ length: size }, (_, id) => ({ id: String(id) })),
      130,
      () => 0,
    ),
    () => 3000,
  );
type Frame = ReturnType<typeof start>;
const advance = (frame: Frame) => tick(game, frame, () => frame.deadline!);
const act = (frame: Frame, playerId: string, action: unknown) =>
  submit(
    game,
    frame,
    { playerId, action, stateVersion: frame.stateVersion, actionId: 'x' },
    new Set(),
    () => frame.deadline! - 1,
  );

describe('Bluff Master', () => {
  it.each([3, 10])('plays and replays a private %d-player match', (size) => {
    const run = (snapshot: Frame) => {
      let frame = snapshot;
      for (const { id } of frame.players) frame = act(frame, id, { text: 'bluff ' + id });
      for (const { id } of frame.players) {
        const view = game.getPlayerView(frame.state, id);
        expect(view.bluff.options).toEqual([]);
        expect(view).not.toHaveProperty('correct');
      }
      frame = advance(frame);
      const optionIds = frame.state.options.map((choice) => choice.id);
      expect(new Set(optionIds).size).toBe(size + 1);
      expect(optionIds.every((id) => /^[a-f0-9]{64}$/.test(id))).toBe(true);
      const truth = frame.state.options.find((choice) => choice.author === null)!;
      const first = frame.state.options.find((choice) => choice.author === '0')!;
      for (const { id } of frame.players) {
        const view = game.getPlayerView(frame.state, id);
        expect(view).not.toHaveProperty('correct');
        expect(view.bluff.options.filter((choice) => choice.disabled)).toHaveLength(1);
        expect(view.bluff.options.every((choice) => !('author' in choice))).toBe(true);
        frame = act(frame, id, { option: id === '0' ? truth.id : first.id });
        expect(game.getPlayerView(frame.state, id).scores[id]).toBe(0);
      }
      frame = advance(advance(frame));
      expect(game.getPlayerView(frame.state, '0').correct).toBe(truth.id);
      expect(game.getResult(frame.state)?.scores['0']).toBe(100 + (size - 1) * 50);
      return advance(frame);
    };
    const snapshot = start(size);
    const live = run(snapshot);
    expect(live.phase).toBe('MATCH_FINISHED');
    expect(run(JSON.parse(JSON.stringify(snapshot)))).toEqual(live);
  });
  it.each([
    { text: 'سَاعَة رَمْلِيَّة' },
    { text: 'In an hourglass!' },
    { text: 'shit' },
    { option: '1' },
    { text: 42 },
  ])('rejects invalid submission %j', (action) =>
    expect(() => act(start(3), '0', action)).toThrow('INVALID'),
  );
  it('rejects normalized duplicates, repeat submissions and own-bluff votes', () => {
    const first = act(start(3), '0', { text: 'غطاء إبريق' });
    expect(() => act(first, '1', { text: 'غطاء ابريق!' })).toThrow('INVALID');
    expect(() => act(first, '0', { text: 'other' })).toThrow('TURN');
    const vote = advance(first);
    expect(() =>
      act(vote, '0', { option: vote.state.options.find((o) => o.author === '0')!.id }),
    ).toThrow('INVALID');
  });
  it.each([
    ['FORBIDDEN', { playerId: 'unknown' }, new Set<string>(), 3001],
    ['DUPLICATE', { actionId: 'seen' }, new Set(['seen']), 3001],
    ['STALE', { stateVersion: 0 }, new Set<string>(), 3001],
    ['LATE', {}, new Set<string>(), 4000],
    ['WRONG_PHASE', {}, new Set<string>(), 5000],
  ] as const)('enforces engine rejection %s', (reason, override, seen, now) => {
    const active = start(3);
    const frame = reason === 'WRONG_PHASE' ? advance(advance(active)) : active;
    expect(() =>
      submit(
        game,
        frame,
        {
          actionId: 'x',
          playerId: '0',
          action: { text: 'box' },
          stateVersion: frame.stateVersion,
          ...override,
        },
        seen,
        () => now,
      ),
    ).toThrow(reason);
  });
});

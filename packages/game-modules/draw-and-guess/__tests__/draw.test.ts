import { expect, test } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createDrawAndGuess } from '..';
import { wordFixtures } from '../../party-words';
import { reportReason } from '../../../validation/src/reporting';

const game = createDrawAndGuess(wordFixtures);
const roster = (size: number) => Array.from({ length: size }, (_, i) => ({ id: String(i + 1) }));
const draw = { kind: 'stroke', batch: 0, segments: [[0, 0, 15, 20]] };

test.each([3, 10])('plays and replays a match with %s players', (size) => {
  const players = roster(size);
  const initial = initialize(game, { rounds: 1, timerMs: 30000 }, players, 41, () => 0);
  const artist = initial.state.players[0]!;
  const guessers = players.filter(({ id }) => id !== artist);
  const word = initial.state.deck[0]!;
  const play = (frame: typeof initial) => {
    const verifyViews = () => {
      for (const { id } of players) {
        const view = game.getPlayerView(frame.state, id).drawing;
        expect(view.word).toEqual(id === artist ? { ar: word.ar, en: word.en } : undefined);
        expect(view).not.toHaveProperty('guesses');
        expect(view).not.toHaveProperty('reports');
      }
    };
    const send = (playerId: string, action: object) => {
      const stateVersion = frame.stateVersion;
      frame = submit(
        game,
        frame,
        { action, playerId, actionId: String(stateVersion), stateVersion },
        new Set(),
        () => 3100,
      );
    };
    verifyViews();
    frame = tick(game, frame, () => 3000);
    send(artist, draw);
    send(guessers[0]!.id, { kind: 'report' });
    expect(game.getPlayerView(frame.state, guessers[0]!.id).drawing.reported).toBe(true);
    expect(game.getPlayerView(frame.state, artist).drawing.reported).toBe(false);
    for (const { id } of guessers) send(id, { kind: 'guess', text: word.en.toUpperCase() });
    verifyViews();
    for (let i = 0; i < 3; i++) frame = tick(game, frame, () => frame.deadline!);
    verifyViews();
    return frame;
  };
  const finished = play(initial);
  expect(finished.phase).toBe('MATCH_FINISHED');
  expect(game.getResult(finished.state)?.scores[artist]).toBe(size - 1);
  expect(play(structuredClone(initial))).toEqual(finished);
});

test('rejects invalid and rate-limited drawing actions', () => {
  const initial = initialize(game, { rounds: 1, timerMs: 30000 }, roster(3), 50, () => 0);
  let frame = tick(game, initial, () => 3000);
  const [artist, guesser] = frame.state.players as [string, string];
  const send = (action: object, override = {}, seen = new Set<string>(), at = 3000) =>
    submit(
      game,
      frame,
      {
        action,
        actionId: 'batch',
        playerId: artist,
        stateVersion: frame.stateVersion,
        ...override,
      },
      seen,
      () => at,
    );
  expect(() => send(draw, { playerId: guesser })).toThrow('TURN');
  expect(() => send(draw, { playerId: 'outsider' })).toThrow('FORBIDDEN');
  expect(() => send(draw, { stateVersion: -1 })).toThrow('STALE');
  expect(() => send(draw, {}, new Set(['batch']))).toThrow('DUPLICATE');
  expect(() => send(draw, {}, new Set(), frame.deadline!)).toThrow('LATE');
  expect(() => send({ ...draw, segments: Array(25).fill(draw.segments[0]) })).toThrow('INVALID');
  expect(() =>
    submit(
      game,
      initial,
      { action: draw, actionId: 'x', playerId: artist, stateVersion: 0 },
      new Set(),
      () => 0,
    ),
  ).toThrow('WRONG_PHASE');
  frame = send(draw);
  expect(() => send({ ...draw, batch: 1 })).toThrow('RATE_LIMIT');
  expect(() => send(draw, {}, new Set(), 3300)).toThrow('INVALID');
  const guess = { kind: 'guess', text: 'incorrect' };
  frame = send(guess, { playerId: guesser });
  expect(() => send(guess, { playerId: guesser })).toThrow('RATE_LIMIT');
  for (const reason of reportReason.options)
    expect(game.validateAction(frame.state, guesser, { kind: 'report', reason }, {
      now: 3000, phase: frame.phase, round: frame.round, random: () => 0,
    })).toEqual({ valid: true });
  expect(() => send({ kind: 'report', reason: 'unknown' }, { playerId: guesser })).toThrow('INVALID');
  frame = send({ kind: 'report', reason: 'privacy_violation' }, { playerId: guesser });
  expect(() => send({ kind: 'report' }, { playerId: guesser })).toThrow('INVALID');
});

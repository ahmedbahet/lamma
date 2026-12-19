import { expect, test } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createSecretImpostor } from '..';
import { wordFixtures } from '../../party-words';

test.each([4, 12])('plays and replays the full match with %s players', (size) => {
  const game = createSecretImpostor(wordFixtures);
  const players = Array.from({ length: size }, (_, i) => ({ id: String(i + 1) }));
  const init = initialize(
    game,
    { rounds: 1, timerMs: 5000, impostorRule: 'lastGuess' },
    players,
    17,
    () => 0,
  );
  const spy = init.state.impostors[0]!;
  const crew = players.filter(({ id }) => id !== spy);
  const begin = tick(game, init, () => init.deadline!);
  let frame = begin;
  const moves: (() => void)[] = [];
  const send = (playerId: string, action: object) => {
    const actionId = String(moves.length);
    const move = () => {
      frame = submit(
        game,
        frame,
        { action, playerId, stateVersion: frame.stateVersion, actionId },
        new Set(),
        () => frame.deadline! - 1,
      );
    };
    move();
    moves.push(move);
  };
  const advance = () => {
    const move = () => {
      frame = tick(game, frame, () => frame.deadline!);
    };
    move();
    moves.push(move);
  };
  const verifyViews = () => {
    const secret = init.state.deck[0]!;
    for (const { id } of players) {
      const projected = game.getPlayerView(frame.state, id);
      expect(Object.keys(projected.scores)).toEqual([id]);
      const own = projected.impostor;
      expect(own.ownSeat).toBe(players.findIndex((player) => player.id === id) + 1);
      expect(own.role).toBe(id === spy ? 'impostor' : 'crew');
      expect(own.word).toEqual(id === spy ? undefined : { ar: secret.ar, en: secret.en });
      expect(own).not.toHaveProperty('votes');
    }
  };
  verifyViews();
  for (const { id } of players) send(id, { kind: 'clue', text: 'مفيد' });
  advance();
  verifyViews();
  send(crew[0]!.id, { kind: 'discussion', text: 'فكروا معايا' });
  advance();
  verifyViews();
  for (const { id } of crew) send(id, { kind: 'vote', seat: Number(spy) });
  advance();
  verifyViews();
  send(spy, { kind: 'guess', text: init.state.deck[0]!.en.toUpperCase() });
  for (let i = 0; i < 3; i++) advance();
  verifyViews();
  expect(frame.phase).toBe('MATCH_FINISHED');
  expect(game.getResult(frame.state)?.scores[spy]).toBe(1);
  expect(game.getResult(frame.state)?.scores[crew[0]!.id]).toBe(0);
  const live = frame;
  frame = structuredClone(begin);
  for (const move of moves) move();
  expect(frame).toEqual(live);
});

test('rejects invalid intents and gives the crew a win on elimination', () => {
  const game = createSecretImpostor(wordFixtures);
  const players = ['1', '2', '3', '4'].map((id) => ({ id }));
  let frame = initialize(game, { rounds: 1, timerMs: 5000 }, players, 17, () => 0);
  const step = () => {
    frame = tick(game, frame, () => frame.deadline!);
  };
  step();
  const spy = frame.state.impostors[0]!;
  const crew = players.filter(({ id }) => id !== spy);
  const intent = {
    actionId: 'used',
    stateVersion: frame.stateVersion,
    playerId: spy,
    action: { kind: 'clue', text: 'مفيد' },
  };
  const send = (override = {}, seen = new Set<string>(), late = false) =>
    submit(
      game,
      frame,
      { ...intent, stateVersion: frame.stateVersion, ...override },
      seen,
      () => frame.deadline! - (late ? 0 : 1),
    );
  expect(() => send({ playerId: 'outsider' })).toThrow('FORBIDDEN');
  expect(() => send({}, new Set(['used']))).toThrow('DUPLICATE');
  expect(() => send({ stateVersion: -1 })).toThrow('STALE');
  expect(() => send({}, new Set(), true)).toThrow('LATE');
  expect(() => send({ action: { kind: 'clue', text: '' } })).toThrow('INVALID');
  expect(() => send({ action: { kind: 'vote', seat: 1 } })).toThrow('WRONG_PHASE');
  frame = send();
  expect(() => send()).toThrow('TURN');
  step();
  step();
  expect(() => send({ action: { kind: 'vote', seat: Number(spy) } })).toThrow('INVALID');
  for (const { id } of crew)
    frame = send({ playerId: id, action: { kind: 'vote', seat: Number(spy) } });
  step();
  expect(frame.state.stage).toBe('reveal');
  expect(game.getResult(frame.state)?.scores[crew[0]!.id]).toBe(1);
});

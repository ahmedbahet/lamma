import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createCompatibility } from '..';
import { choicePrompt } from '../../would-you-rather';
import { socialFixtures } from '../../social-fixtures';

const game = createCompatibility(
  socialFixtures('compatibility').map((prompt) => choicePrompt.parse(prompt)),
);
const players = [{ id: 'p1' }, { id: 'p2' }];
const start = () => initialize(game, { rounds: 2, timerMs: 1000 }, players, 42, () => 0);
type Frame = ReturnType<typeof start>;
const advance = (frame: Frame) => tick(game, frame, () => frame.deadline!);
const send = (frame: Frame, playerId: string, option: string) =>
  submit(
    game,
    frame,
    { playerId, action: { option }, stateVersion: frame.stateVersion, actionId: 'test' },
    new Set(),
    () => frame.deadline! - 1,
  );
const finish = (frame: Frame) => advance(advance(advance(frame)));

it.each([true, false])('replays a two-seat match with sharing permission %s', (shareAllowed) => {
  const run = (snapshot: Frame) => {
    let frame = advance(snapshot);
    expect(() => send(frame, 'p1', 'a')).toThrow('INVALID');
    frame = send(frame, 'p1', 'consentYes');
    expect(game.getPlayerView(frame.state, 'p1').en).toBe('');
    expect(game.getPlayerView(frame.state, 'p2').social.options).toBeUndefined();
    frame = advance(send(frame, 'p2', 'consentYes'));
    frame = send(frame, 'p1', 'a');
    expect(() => send(frame, 'p1', 'b')).toThrow('TURN');
    expect(game.getPlayerView(frame.state, 'p2')).not.toHaveProperty('responses');
    expect(game.getPlayerView(frame.state, 'p2').social.summary).toBeUndefined();
    frame = send(frame, 'p2', 'a');
    for (let i = 0; i < 4; i++) frame = advance(frame);
    frame = send(frame, 'p1', 'skip');
    expect(game.getPlayerView(frame.state, 'p1').social.summary).toBeUndefined();
    frame = advance(send(frame, 'p2', 'b'));
    const summary = { matched: 1, different: 0, declined: 1 };
    for (const { id } of players)
      expect(game.getPlayerView(frame.state, id).social.summary).toEqual(summary);
    frame = send(frame, 'p1', 'shareYes');
    expect(game.getResult(frame.state)).toBeNull();
    frame = finish(send(frame, 'p2', shareAllowed ? 'shareYes' : 'shareNo'));
    expect(frame.phase).toBe('MATCH_FINISHED');
    expect(game.getResult(frame.state)?.compatibility).toEqual({ summary, shareAllowed });
    return frame;
  };
  const snapshot = start();
  expect(run(snapshot)).toEqual(run(JSON.parse(JSON.stringify(snapshot))));
});

it.each(['silence', 'decline', 'answer-timeout'])('closes %s with no summary', (cause) => {
  let frame = send(advance(start()), 'p1', 'consentYes');
  if (cause === 'decline') frame = send(frame, 'p2', 'consentNo');
  if (cause === 'answer-timeout') frame = send(advance(send(frame, 'p2', 'consentYes')), 'p1', 'a');
  frame = finish(frame);
  expect(game.getResult(frame.state)?.compatibility).toEqual({
    summary: null,
    shareAllowed: false,
  });
});

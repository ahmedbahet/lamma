import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createMostLikelyTo } from '..';
import { socialFixtures } from '../../social-fixtures';
import { socialPrompt } from '../../social-content';

const game = createMostLikelyTo(socialFixtures('most-likely-to').map((p) => socialPrompt.parse(p)));
it('removes a player who leaves before the nomination ballot opens', () => {
  const players = ['first', 'second', 'third'].map((id) => ({ id }));
  let frame = initialize(game, { rounds: 1, timerMs: 1000 }, players, 4, () => 0);
  frame = tick(game, frame, () => 3000);
  for (const option of ['joinNominations', 'leavePoll']) {
    frame = submit(
      game,
      frame,
      {
        playerId: 'first',
        action: { option },
        stateVersion: frame.stateVersion,
        actionId: option,
      },
      new Set(),
      () => 3001,
    );
  }
  frame = tick(game, frame, () => 4000);
  expect(game.getPlayerView(frame.state, 'second').social.options).toEqual([]);
  expect(game.getPlayerView(frame.state, 'first').social.message).toBe('leftPoll');
});

it.each([3, 15])('replays %d players with opt-outs absent from picks and results', (size) => {
  const players = Array.from({ length: size }, (_, i) => ({ id: String(i) }));
  const first = initialize(game, { rounds: 1, timerMs: 1000 }, players, 30, () => 0);
  const run = (snapshot: typeof first) => {
    let live = tick(game, snapshot, () => 3000);
    const send = (playerId: string, option: string) => {
      live = submit(
        game,
        live,
        { playerId, action: { option }, stateVersion: live.stateVersion, actionId: 'test' },
        new Set(),
        () => live.deadline! - 1,
      );
    };
    send('0', 'optOut');
    send('1', 'joinNominations');
    send('2', 'joinNominations');
    for (const { id } of players)
      expect(game.getPlayerView(live.state, id).social.options).toEqual([]);
    live = tick(game, live, () => live.deadline!);
    expect(() => send('0', '0')).toThrow('INVALID');
    send('0', '1');
    send('1', 'optOut');
    for (const { id } of players) {
      const options = game.getPlayerView(live.state, id).social.options;
      expect(options.map((option) => option.id)).toEqual(['2']);
      expect(options[0]).not.toHaveProperty('votes');
      send(id, id === '2' ? 'skip' : '2');
    }
    expect(() => send('0', '2')).toThrow();
    for (let i = 0; i < 3; i++) live = tick(game, live, () => live.deadline!);
    expect(live.phase).toBe('MATCH_FINISHED');
    expect(game.getResult(live.state)?.polls?.[0]?.options).toEqual([
      expect.objectContaining({ id: '2', seat: 3, votes: size - 1 }),
    ]);
    return live;
  };
  expect(run(first)).toEqual(run(JSON.parse(JSON.stringify(first))));
});

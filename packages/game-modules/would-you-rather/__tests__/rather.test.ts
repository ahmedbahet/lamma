import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { choicePrompt, createWouldYouRather } from '..';
import { socialFixtures } from '../../social-fixtures';

const game = createWouldYouRather(
  socialFixtures('would-you-rather').map((p) => choicePrompt.parse(p)),
);
it.each([2, 20])('replays a %d-player private poll and publishes only the tally', (size) => {
  const players = Array.from({ length: size }, (_, i) => ({ id: String(i) }));
  const frame = initialize(game, { rounds: 1, timerMs: 1000 }, players, 123, () => 0);
  const run = (snapshot: typeof frame) => {
    let live = tick(game, snapshot, () => 3000);
    const vote = (id: string, option: string) =>
      submit(
        game,
        live,
        { playerId: id, action: { option }, stateVersion: live.stateVersion, actionId: 'test' },
        new Set(),
        () => 3001,
      );
    expect(() => vote('0', 'c')).toThrow('INVALID');
    live = vote('0', 'a');
    expect(() => vote('0', 'b')).toThrow('TURN');
    for (const { id } of players.slice(1)) {
      const view = game.getPlayerView(live.state, id);
      expect(view.answered).toBe(false);
      for (const option of view.social.options) expect(option).not.toHaveProperty('votes');
      live = vote(id, 'b');
    }
    for (let i = 0; i < 3; i++) live = tick(game, live, () => live.deadline!);
    expect(live.phase).toBe('MATCH_FINISHED');
    expect(game.getResult(live.state)?.polls?.[0]?.options.map(({ votes }) => votes)).toEqual([
      1,
      size - 1,
    ]);
    expect(game.getResult(live.state)).not.toHaveProperty('votes');
    return live;
  };
  expect(run(frame)).toEqual(run(JSON.parse(JSON.stringify(frame))));
});

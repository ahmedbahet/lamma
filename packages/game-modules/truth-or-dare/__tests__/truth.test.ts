import { expect, it } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { createTruthOrDare, truthPrompt } from '..';
import { socialFixtures } from '../../social-fixtures';

const game = createTruthOrDare(
  socialFixtures('truth-or-dare').map((prompt) => truthPrompt.parse(prompt)),
);
it.each([2, 10])('replays a %d-player choice-and-skip round with private prompts', (size) => {
  const players = Array.from({ length: size }, (_, i) => ({ id: String(i) }));
  const frame = initialize(
    game,
    { rounds: 1, timerMs: 1000, categories: ['creative'] },
    players,
    23,
    () => 0,
  );
  const run = (snapshot: typeof frame) => {
    let live = tick(game, snapshot, () => 3000);
    const send = (playerId: string, option: string) => {
      live = submit(
        game,
        live,
        { playerId, action: { option }, stateVersion: live.stateVersion, actionId: 'test' },
        new Set(),
        () => 3001,
      );
    };
    expect(() => send('0', 'done')).toThrow('TURN');
    expect(() => send('0', 'unknown')).toThrow('INVALID');
    send('0', 'truth');
    expect(live.state.decks.truth[0]!.category).toBe('creative');
    expect(game.getPlayerView(live.state, '0').en).toBeTruthy();
    expect(() => send('0', 'dare')).toThrow('TURN');
    for (const { id } of players.slice(1)) {
      expect(game.getPlayerView(live.state, id).en).toBe('');
      send(id, 'skip');
    }
    send('0', 'skip');
    expect(live.deadline).toBe(3001);
    for (let i = 0; i < 3; i++) live = tick(game, live, () => live.deadline!);
    expect(live.phase).toBe('MATCH_FINISHED');
    return live;
  };
  expect(run(frame)).toEqual(run(JSON.parse(JSON.stringify(frame))));
});

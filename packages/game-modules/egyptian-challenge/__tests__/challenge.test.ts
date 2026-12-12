import { expect, test } from 'vitest';
import { initialize, submit, tick } from '@lamma/game-engine';
import { gameWithQuestions, resolveGame } from '../../registry';

const questions = [
  { id: '1', ar: 'قطة', en: 'cat', accepted: ['a cat'] },
  { id: '2', ar: 'كلب', en: 'dog', accepted: ['a dog'] },
];
const content = [
  { slug: 'guess-emoji', content: questions },
  {
    slug: 'riddles',
    content: questions.map((q) => ({ ...q, hint: { ar: 'حيوان', en: 'animal' } })),
  },
];
const game = gameWithQuestions('egyptian-challenge', content);
const config = {
  rounds: 3,
  timerMs: 60000,
  categories: ['guess-emoji', 'riddles'],
  difficulty: 'hard',
};

test.each([2, 10])('transitions and recovers a playlist with %s players', (size) => {
  const players = Array.from({ length: size }, (_, i) => ({ id: String(i + 1) }));
  const frame = initialize(game, config, players, 24, () => 0);
  const player = players[0]!.id;
  const play = (module: typeof game, start: typeof frame) => {
    let current = start;
    const prompts = new Set<string>();
    for (const slug of ['guess-emoji', 'riddles', 'guess-emoji']) {
      current = tick(module, current, () => current.deadline!);
      expect(current.deadline).toBeGreaterThan(0);
      const view = module.getPlayerView(current.state, player) as {
        challenge: { slug: string; view: { en: string; correct?: string } };
      };
      expect(view.challenge.slug).toBe(slug);
      for (const { id } of players) {
        const output = module.getPlayerView(current.state, id) as typeof view;
        expect(output.challenge.view.correct).toBeUndefined();
      }
      if (slug === 'guess-emoji') {
        expect(prompts.has(view.challenge.view.en)).toBe(false);
        prompts.add(view.challenge.view.en);
      }
      current = submit(
        module,
        current,
        {
          actionId: String(current.stateVersion),
          playerId: player,
          stateVersion: current.stateVersion,
          action: { text: 'a ' + view.challenge.view.en },
        },
        new Set(),
        () => current.deadline! - 1,
      );
      for (let i = 0; i < 3; i++) current = tick(module, current, () => current.deadline!);
    }
    return current;
  };
  const completed = play(game, frame);
  expect(completed.phase).toBe('MATCH_FINISHED');
  expect(game.getResult(completed.state)?.scores[player]).toBeGreaterThan(0);
  expect(game.getResult(completed.state)?.scores[players[1]!.id]).toBe(0);
  expect(play(resolveGame('egyptian-challenge', '1'), structuredClone(frame))).toEqual(completed);
});

test('validates playlist, deadline, membership and child intents', () => {
  const players = [{ id: '1' }, { id: '2' }];
  expect(() =>
    initialize(game, { ...config, categories: ['riddles', 'riddles'] }, players, 24, () => 0),
  ).toThrow();
  expect(() => initialize(game, { ...config, rounds: 1 }, players, 24, () => 0)).toThrow(
    'INVALID_PLAYLIST',
  );
  const frame = tick(
    game,
    initialize(game, config, players, 24, () => 0),
    () => 3000,
  );
  expect(frame.deadline).toBe(15000);
  const intent = {
    actionId: 'first',
    playerId: '1',
    stateVersion: frame.stateVersion,
    action: { text: 'a dog' },
  };
  const send = (override = {}, seen = new Set<string>(), now = 3500) =>
    submit(game, frame, { ...intent, ...override }, seen, () => now);
  expect(() => send({ playerId: '3' })).toThrow('FORBIDDEN');
  expect(() => send({}, new Set(['first']))).toThrow('DUPLICATE');
  expect(() => send({ stateVersion: -1 })).toThrow('STALE');
  expect(() => send({}, new Set(), 15000)).toThrow('LATE');
  expect(() => send({ action: { guess: true } })).toThrow('INVALID');
  const next = send();
  expect(() =>
    submit(game, next, { ...intent, stateVersion: next.stateVersion }, new Set(), () => 3500),
  ).toThrow('TURN');
});

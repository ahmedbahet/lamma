import { describe, expect, it, vi } from 'vitest';
import { initialize, tick } from '@lamma/game-engine';
import { skillView } from '../../validation/src/games';
import { resolveGame, skillCatalog } from '../registry';
const players = [
  { id: '00000000-0000-7000-8000-000000000001' },
  { id: '00000000-0000-7000-8000-000000000002' },
];
describe('skill game registration', () => {
  it.each(skillCatalog)('$id produces a validated player view', ({ id }) => {
    const game = resolveGame(id, '1');
    const frame = tick(
      game,
      initialize(game, { rounds: 1, timerMs: 60000 }, players, 9, () => 0),
      () => 3000,
    );
    for (const player of players)
      expect(skillView.safeParse(game.getPlayerView(frame.state, player.id)).success).toBe(true);
  });
  it('refuses to start the fixture dictionary in production', () => {
    try {
      vi.stubEnv('NODE_ENV', 'production');
      expect(() =>
        initialize(
          resolveGame('word-challenge', '1'),
          { rounds: 1, timerMs: 60000 },
          players,
          9,
          () => 0,
        ),
      ).toThrow('REVIEWED_DICTIONARY_REQUIRED');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

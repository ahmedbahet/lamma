import type { GameModule } from '@lamma/game-engine';
import { z } from 'zod';
const action = z.strictObject({ op: z.literal('increment') });
type State = { ids: string[]; count: number; secret: number; done: boolean; rounds: number };
export const counter: GameModule<State, unknown, { count: number; turn: boolean }> = {
  id: 'test-counter',
  version: '1',
  createInitialState(config, players, ctx) {
    if (players.length < 2 || players.length > 4) throw Error('INVALID_SIZE');
    return {
      ids: players.map((p) => p.id),
      count: 0,
      secret: ctx.random(),
      done: false,
      rounds: config.rounds,
    };
  },
  validateAction(s, id, input) {
    if (s.ids[s.count % s.ids.length] !== id) return { valid: false, reason: 'TURN' };
    if (!action.safeParse(input).success) return { valid: false, reason: 'INVALID' };
    return { valid: true };
  },
  applyAction: (s, _, __, ctx) => ({ ...s, count: s.count + 1, secret: ctx.random() }),
  onDeadline: (s, ctx) => ({ ...s, done: ctx.round === s.rounds }),
  getPlayerView: (s, id) => ({
    count: s.count,
    turn: !s.done && s.ids[s.count % s.ids.length] === id,
  }),
  getResult: (s) =>
    s.done
      ? {
          scores: Object.fromEntries(
            s.ids.map((id, i) => [id, Math.ceil((s.count - i) / s.ids.length)]),
          ),
        }
      : null,
};

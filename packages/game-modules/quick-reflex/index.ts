import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
const action = z.strictObject({ op: z.literal('respond') });
type State = {
  players: string[];
  delay: number;
  cue: number;
  visible: boolean;
  cueAt: number | null;
  responses: Record<string, number>;
  done: boolean;
};
function view(s: State, player: string) {
  return {
    cue: s.visible ? s.cue : null,
    responded: Object.hasOwn(s.responses, player),
    finished: s.done,
  };
}
export const quickReflex: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'quick-reflex',
  version: '1',
  createInitialState(_config, players, ctx) {
    if (
      players.length < 2 ||
      players.length > 6 ||
      new Set(players.map((p) => p.id)).size !== players.length
    )
      throw Error('INVALID_SIZE');
    return {
      players: players.map((p) => p.id),
      delay: 1000 + Math.floor(ctx.random() * 4001),
      cue: Math.floor(ctx.random() * 3),
      visible: false,
      cueAt: null,
      responses: {},
      done: false,
    };
  },
  activeDelay: (s) => s.delay,
  publicDeadline: (s, deadline) => (s.visible ? deadline : null),
  continueRound: (s, ctx) => (s.visible ? null : { ...s, visible: true, cueAt: ctx.now }),
  validateAction(s, player, raw, ctx) {
    if (ctx.phase !== 'ROUND_ACTIVE' || s.done || !s.visible)
      return { valid: false, reason: 'WRONG_PHASE' };
    if (!s.players.includes(player) || Object.hasOwn(s.responses, player))
      return { valid: false, reason: 'TURN' };
    return action.safeParse(raw).success ? { valid: true } : { valid: false, reason: 'INVALID' };
  },
  applyAction: (s, player, _raw, ctx) => ({
    ...s,
    responses: { ...s.responses, [player]: Math.max(0, ctx.now - s.cueAt! - 100) },
  }),
  allAnswered: (s) => Object.keys(s.responses).length === s.players.length,
  onDeadline: (s) => ({ ...s, done: true }),
  getPlayerView: view,
  getResult: (s) =>
    s.done || Object.keys(s.responses).length === s.players.length
      ? {
          scores: Object.fromEntries(
            s.players.map((player) => [
              player,
              Object.hasOwn(s.responses, player) ? Math.max(0, 10000 - s.responses[player]!) : 0,
            ]),
          ),
        }
      : null,
};

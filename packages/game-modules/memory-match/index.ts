import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
const action = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('flip'), tile: z.int().min(0).max(15) }),
  z.strictObject({ op: z.literal('continue') }),
]);
type State = {
  players: string[];
  board: number[];
  matched: number[];
  revealed: number[];
  scores: Record<string, number>;
  turn: number;
  done: boolean;
  timedOut: boolean;
};
function view(s: State, player: string) {
  return {
    tiles: s.board.map((value, index) => ({
      id: index,
      value: s.matched.includes(index) || s.revealed.includes(index) ? value : null,
      matched: s.matched.includes(index),
    })),
    scores: s.scores,
    turn: !s.done && s.players[s.turn] === player,
    pending: s.revealed.length === 2,
    finished: s.done,
  };
}
export const memoryMatch: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'memory-match',
  version: '1',
  createInitialState(_config, players, ctx) {
    if (
      players.length < 2 ||
      players.length > 4 ||
      new Set(players.map((p) => p.id)).size !== players.length
    )
      throw Error('INVALID_SIZE');
    const board = Array.from({ length: 16 }, (_, i) => Math.floor(i / 2));
    for (let i = board.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [board[i], board[j]] = [board[j]!, board[i]!];
    }
    return {
      players: players.map((p) => p.id),
      board,
      matched: [],
      revealed: [],
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      turn: 0,
      done: false,
      timedOut: false,
    };
  },
  validateAction(s, player, raw, ctx) {
    if (ctx.phase !== 'ROUND_ACTIVE' || s.done) return { valid: false, reason: 'WRONG_PHASE' };
    if (s.players[s.turn] !== player) return { valid: false, reason: 'TURN' };
    const parsed = action.safeParse(raw);
    if (!parsed.success) return { valid: false, reason: 'INVALID' };
    if (parsed.data.op === 'continue')
      return s.revealed.length === 2 ? { valid: true } : { valid: false, reason: 'INVALID' };
    return s.revealed.length < 2 &&
      !s.revealed.includes(parsed.data.tile) &&
      !s.matched.includes(parsed.data.tile)
      ? { valid: true }
      : { valid: false, reason: 'INVALID' };
  },
  applyAction(s, player, raw) {
    const input = action.parse(raw);
    if (input.op === 'flip') return { ...s, revealed: [...s.revealed, input.tile] };
    const match = s.board[s.revealed[0]!] === s.board[s.revealed[1]!];
    const matched = match ? [...s.matched, ...s.revealed] : s.matched;
    return {
      ...s,
      matched,
      revealed: [],
      scores: match ? { ...s.scores, [player]: s.scores[player]! + 1 } : s.scores,
      turn: match ? s.turn : (s.turn + 1) % s.players.length,
      done: matched.length === s.board.length,
    };
  },
  onDeadline: (s) => ({ ...s, done: true, timedOut: true }),
  getPlayerView: view,
  getResult: (s) =>
    s.done ? { scores: s.scores, ...(s.timedOut ? { unscored: true } : {}) } : null,
};

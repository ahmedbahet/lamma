import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';
const move = z.strictObject({ column: z.int().min(0).max(6) });
type State = {
  players: string[];
  board: (string | null)[];
  turn: number;
  finished: boolean;
  winner: string | null;
  timedOut: boolean;
};
function view(s: State, player: string) {
  return {
    board: s.board,
    turn: !s.finished && s.players[s.turn] === player,
    winner: s.winner,
    finished: s.finished,
  };
}
function wins(board: (string | null)[], row: number, col: number, player: string) {
  return [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ].some(([dr, dc]) => {
    let count = 1;
    for (const sign of [-1, 1])
      for (let n = 1; n < 4; n++) {
        const r = row + sign * n * dr!,
          c = col + sign * n * dc!;
        if (r < 0 || r >= 6 || c < 0 || c >= 7 || board[r * 7 + c] !== player) break;
        count++;
      }
    return count >= 4;
  });
}
export const fourInARow: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'four-in-a-row',
  version: '1',
  createInitialState(_config, players) {
    if (players.length !== 2 || players[0]!.id === players[1]!.id) throw Error('INVALID_SIZE');
    return {
      players: players.map((p) => p.id),
      board: Array<string | null>(42).fill(null),
      turn: 0,
      finished: false,
      winner: null,
      timedOut: false,
    };
  },
  validateAction(s, player, raw, ctx) {
    if (ctx.phase !== 'ROUND_ACTIVE' || s.finished) return { valid: false, reason: 'WRONG_PHASE' };
    if (s.players[s.turn] !== player) return { valid: false, reason: 'TURN' };
    const parsed = move.safeParse(raw);
    if (!parsed.success || s.board[parsed.data.column] !== null)
      return { valid: false, reason: 'INVALID' };
    return { valid: true };
  },
  applyAction(s, player, raw) {
    const board = [...s.board],
      col = move.parse(raw).column;
    let row = 5;
    while (board[row * 7 + col] !== null) row--;
    board[row * 7 + col] = player;
    const won = wins(board, row, col, player);
    return {
      ...s,
      board,
      turn: 1 - s.turn,
      winner: won ? player : null,
      finished: won || board.every(Boolean),
    };
  },
  onDeadline: (s) => ({ ...s, finished: true, timedOut: true }),
  getPlayerView: view,
  getResult: (s) =>
    s.finished
      ? {
          scores: Object.fromEntries(s.players.map((id) => [id, s.winner === id ? 1 : 0])),
          ...(s.timedOut ? { unscored: true } : {}),
        }
      : null,
};

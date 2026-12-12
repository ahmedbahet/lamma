import { z } from 'zod';
import type { GameModule } from '@lamma/game-engine';

const move = z.strictObject({ cell: z.int().min(0).max(8) });
type State = {
  players: string[];
  board: (string | null)[];
  turn: number;
  finished: boolean;
  winner: string | null;
  timedOut: boolean;
};
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
function view(s: State, player: string) {
  return {
    board: s.board,
    turn: !s.finished && s.players[s.turn] === player,
    winner: s.winner,
    finished: s.finished,
  };
}
export const xo: GameModule<State, unknown, ReturnType<typeof view>> = {
  id: 'xo',
  version: '1',
  createInitialState(_config, players) {
    if (players.length !== 2 || players[0]!.id === players[1]!.id) throw Error('INVALID_SIZE');
    return {
      players: players.map((p) => p.id),
      board: Array<string | null>(9).fill(null),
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
    if (!parsed.success || s.board[parsed.data.cell] !== null)
      return { valid: false, reason: 'INVALID' };
    return { valid: true };
  },
  applyAction(s, player, raw) {
    const board = [...s.board];
    board[move.parse(raw).cell] = player;
    const won = lines.some((line) => line.every((cell) => board[cell] === player));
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

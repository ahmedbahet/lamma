import { randomInt } from 'node:crypto';
import { gameWithQuestions } from '@lamma/game-modules';
import { blindDateGameState, blindDateGameView, type BlindDateInput } from '@lamma/validation';

const game = gameWithQuestions('compatibility', [
  {
    id: 'date-morning',
    category: 'social',
    ar: 'تبدأ يوم إجازتك بإيه؟',
    en: 'How would you start a day off?',
    choices: [
      { ar: 'فطار هادي', en: 'A quiet breakfast' },
      { ar: 'تمشية بدري', en: 'An early walk' },
    ],
  },
  {
    id: 'date-story',
    category: 'social',
    ar: 'تختار حكاية إيه للسهرة؟',
    en: 'What kind of story would you choose for the evening?',
    choices: [
      { ar: 'حكاية مضحكة', en: 'Comedy' },
      { ar: 'حكاية غموض', en: 'Mystery' },
    ],
  },
  {
    id: 'date-game',
    category: 'social',
    ar: 'تختار تلعب إيه مع حد جديد؟',
    en: 'What would you play with someone new?',
    choices: [
      { ar: 'لعبة أسئلة', en: 'A trivia game' },
      { ar: 'لعبة تعاونية', en: 'A cooperative game' },
    ],
  },
]);

const seatId = (seat: number) => String(seat);
const context = (now: Date, turn: number) => ({
  now: now.getTime(),
  round: Math.max(1, Math.min(3, turn)),
  phase: 'ROUND_ACTIVE' as const,
  random: () => randomInt(2 ** 32) / 2 ** 32,
});

export function startBlindGame(now: Date) {
  const players = [1, 2].map((seat) => ({ id: seatId(seat) }));
  return blindDateGameState.parse(
    game.createInitialState({ rounds: 3, timerMs: 60000 }, players, context(now, 0)),
  );
}

export function blindGameView(state: unknown, seat: number) {
  return blindDateGameView.parse(game.getPlayerView(state, seatId(seat)));
}

export function playBlindRound(
  state: unknown,
  seat: number,
  turn: number,
  choice: Extract<BlindDateInput, { action: 'CHOOSE' }>['choice'],
  now: Date,
) {
  const ctx = context(now, turn);
  const input = { option: choice };
  const player = seatId(seat);
  if (!game.validateAction(state, player, input, ctx).valid) throw Error('CONFLICT');
  const next = game.applyAction(state, player, input, ctx);
  if (!game.allAnswered?.(next))
    return { state: blindDateGameState.parse(next), turn, outcome: null };
  const continued = game.continueRound?.(next, ctx);
  if (continued)
    return { state: blindDateGameState.parse(continued), turn: turn + 1, outcome: null };
  const settled = game.onDeadline(next, ctx);
  const outcome = game.getResult(settled)?.compatibility;
  if (outcome) return { state: blindDateGameState.parse(settled), turn, outcome };
  return {
    state: blindDateGameState.parse(game.nextRound?.(settled)),
    turn: turn + 1,
    outcome: null,
  };
}

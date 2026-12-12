export type Player = { id: string };
export type GameConfig = { rounds: number; timerMs: number; [key: string]: unknown };
export type PollOption = { id: string; ar: string; en: string; seat?: number; votes: number };
export type PollResult = { ar: string; en: string; options: PollOption[] };
export type Similarity = { matched: number; different: number; declined: number };
export type CompatibilityResult = { summary: Similarity | null; shareAllowed: boolean };
export type GameResult = {
  scores: Record<string, number>;
  polls?: PollResult[];
  compatibility?: CompatibilityResult;
  unscored?: true;
};
export type ValidationResult = { valid: true } | { valid: false; reason: string };
export type Context = {
  now: number;
  deadline?: number | null;
  random: () => number;
  round: number;
  phase: Phase;
};
export interface GameModule<S, A, V> {
  id: string;
  version: string;
  createInitialState(config: GameConfig, players: Player[], ctx: Context): S;
  validateAction(state: S, playerId: string, action: A, ctx: Context): ValidationResult;
  applyAction(state: S, playerId: string, action: A, ctx: Context): S;
  onDeadline(state: S, ctx: Context): S;
  nextRound?(state: S): S;
  allAnswered?(state: S): boolean;
  continueRound?(state: S, ctx: Context): S | null;
  activeDelay?(state: S, config: GameConfig): number;
  publicDeadline?(state: S, deadline: number | null): number | null;
  getPlayerView(state: S, playerId: string): V;
  getResult(state: S): GameResult | null;
}
const edges = {
  CREATED: ['LOBBY'],
  LOBBY: ['COUNTDOWN'],
  COUNTDOWN: ['ROUND_ACTIVE'],
  ROUND_ACTIVE: ['ROUND_RESOLVING'],
  ROUND_RESOLVING: ['ROUND_RESULTS'],
  ROUND_RESULTS: ['COUNTDOWN', 'MATCH_FINISHED'],
  MATCH_FINISHED: ['RESULTS_PERSISTED'],
  RESULTS_PERSISTED: ['CLOSED'],
  CANCELLED: ['CLOSED'],
  CLOSED: [],
  RECOVERING: [],
} as const;
export type Phase = keyof typeof edges;
type Lifecycle = { phase: Phase; resume?: Phase };
export function transition(from: Lifecycle, to: Phase): Lifecycle {
  const normal: readonly Phase[] = edges[from.phase];
  if (from.phase === 'RECOVERING') {
    if (to === from.resume) return { phase: to };
  } else if (normal.includes(to)) return { phase: to };
  else if (!['CLOSED', 'CANCELLED', 'RESULTS_PERSISTED'].includes(from.phase)) {
    if (to === 'RECOVERING') return { phase: to, resume: from.phase };
    if (to === 'CANCELLED' && from.phase !== 'MATCH_FINISHED') return { phase: to };
  }
  throw new Error('INVALID_TRANSITION');
}
export type Frame<S> = Lifecycle & {
  state: S;
  stateVersion: number;
  deadline: number | null;
  round: number;
  seed: number;
  players: Player[];
  config: GameConfig;
};
export type Intent<A> = { actionId: string; stateVersion: number; action: A; playerId: string };
export type Clock = () => number;
// Store the generator cursor with the frame so replay consumes the same sequence.
function context(frame: Pick<Frame<unknown>, 'seed' | 'round' | 'phase'>, clock: Clock): Context {
  return {
    now: clock(),
    round: frame.round,
    phase: frame.phase,
    random: () => {
      frame.seed = (Math.imul(1664525, frame.seed) + 1013904223) >>> 0;
      return frame.seed / 4294967296;
    },
  };
}
export function initialize<S, A, V>(
  game: GameModule<S, A, V>,
  config: GameConfig,
  players: Player[],
  seed: number,
  clock: Clock,
): Frame<S> {
  const base = {
    ...transition(transition({ phase: 'CREATED' }, 'LOBBY'), 'COUNTDOWN'),
    round: 1,
    seed,
  };
  const ctx = context(base, clock);
  const state = game.createInitialState(config, players, ctx);
  return { ...base, config, players, state, stateVersion: 0, deadline: ctx.now + 3000 };
}
export function submit<S, A, V>(
  game: GameModule<S, A, V>,
  frame: Frame<S>,
  intent: Intent<A>,
  seen: ReadonlySet<string>,
  clock: Clock,
): Frame<S> {
  const { action, actionId, playerId, stateVersion } = intent;
  if (!frame.players.some((p) => p.id === playerId)) throw new Error('FORBIDDEN');
  if (seen.has(actionId)) throw new Error('DUPLICATE');
  if (stateVersion !== frame.stateVersion) throw new Error('STALE');
  if (frame.phase !== 'ROUND_ACTIVE') throw new Error('WRONG_PHASE');
  const next = structuredClone(frame);
  const ctx = context(next, clock);
  ctx.deadline = frame.deadline;
  if (frame.deadline === null || ctx.now >= frame.deadline) throw new Error('LATE');
  const result = game.validateAction(next.state, playerId, action, ctx);
  if (!result.valid) throw new Error(result.reason);
  next.state = game.applyAction(next.state, playerId, action, ctx);
  next.stateVersion++;
  if (game.allAnswered?.(next.state) || game.getResult(next.state) !== null)
    next.deadline = ctx.now;
  return next;
}
export function tick<S, A, V>(game: GameModule<S, A, V>, frame: Frame<S>, clock: Clock): Frame<S> {
  const next = structuredClone(frame);
  const ctx = context(next, clock);
  if (next.deadline === null || ctx.now < next.deadline) throw new Error('NOT_DUE');
  const advance = (phase: Phase, delay: number | null) => {
    Object.assign(next, transition(frame, phase));
    next.deadline = delay === null ? null : ctx.now + delay;
  };
  switch (frame.phase) {
    case 'COUNTDOWN':
      advance('ROUND_ACTIVE', game.activeDelay?.(next.state, frame.config) ?? frame.config.timerMs);
      break;
    case 'ROUND_ACTIVE':
      {
        const continuation = game.continueRound?.(next.state, ctx);
        if (continuation != null) {
          next.state = continuation;
          next.deadline = ctx.now + frame.config.timerMs;
          break;
        }
      }
      if (game.getResult(next.state) === null) next.state = game.onDeadline(next.state, ctx);
      advance('ROUND_RESOLVING', 0);
      break;
    case 'ROUND_RESOLVING':
      advance('ROUND_RESULTS', 1500);
      break;
    case 'ROUND_RESULTS':
      if (game.getResult(next.state) !== null) advance('MATCH_FINISHED', null);
      else if (frame.round < frame.config.rounds) {
        next.round++;
        if (game.nextRound) next.state = game.nextRound(next.state);
        advance('COUNTDOWN', 3000);
      } else advance('CANCELLED', null);
      break;
    default:
      throw new Error('INVALID_TRANSITION');
  }
  next.stateVersion++;
  return next;
}

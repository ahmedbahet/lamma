import { impostorView, partyView } from '@lamma/validation';

export type VisibleSubmission =
  | { kind: 'clue' | 'remark'; seat: number }
  | { kind: 'bluff'; optionId: string };

// The caller must first authenticate the current participant and obtain this view from the authoritative frame.
export function canReportVisibleSubmission(input: {
  gameId: string; phase: string; playerId: string; ownSeat: number;
  view: unknown; state: unknown; submission: VisibleSubmission;
}): boolean {
  if (input.phase !== 'ROUND_ACTIVE' || !Number.isInteger(input.ownSeat) || input.ownSeat < 1) return false;
  const target = input.submission;
  if (input.gameId === 'secret-impostor' && (target.kind === 'clue' || target.kind === 'remark')) {
    const parsed = impostorView.safeParse(input.view);
    if (!parsed.success || target.seat === input.ownSeat || !Number.isInteger(target.seat)) return false;
    const view = parsed.data.impostor;
    if (view.stage !== 'discussion' && view.stage !== 'vote') return false;
    const entries = target.kind === 'clue' ? view.clues : view.remarks;
    return entries.some((entry) => entry.seat === target.seat);
  }
  if (input.gameId !== 'bluff-master' || target.kind !== 'bluff') return false;
  const parsed = partyView.safeParse(input.view);
  const bluff = parsed.success ? parsed.data.bluff : undefined;
  if (!bluff || bluff.stage !== 'vote' || !bluff.options.some((option) => option.id === target.optionId && !option.disabled)) return false;
  if (!input.state || typeof input.state !== 'object' || !('options' in input.state) || !Array.isArray(input.state.options)) return false;
  return input.state.options.some((option: unknown) =>
    !!option && typeof option === 'object' && 'id' in option && 'author' in option &&
    option.id === target.optionId && typeof option.author === 'string' && option.author !== input.playerId,
  );
}

export function visibleSubmissionAuthor(
  players: readonly { id: string }[], state: unknown, submission: VisibleSubmission,
) {
  if (submission.kind !== 'bluff') return players[submission.seat - 1]?.id;
  if (!state || typeof state !== 'object' || !('options' in state) || !Array.isArray(state.options))
    return undefined;
  const authors = state.options.flatMap((option: unknown) => (
    option && typeof option === 'object' && 'id' in option && option.id === submission.optionId &&
    'author' in option && typeof option.author === 'string' ? [option.author] : []
  ));
  return authors.length === 1 && players.some((player) => player.id === authors[0]) ? authors[0] : undefined;
}

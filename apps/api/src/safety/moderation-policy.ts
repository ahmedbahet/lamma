import { allows, type Subject } from '@lamma/permissions';

type StaffGrant = { role: 'moderator' | 'admin'; mfaAt: Date };
export function requireModerationAccess(
  subject: Subject,
  grant: StaffGrant | null,
  sessionIsActive: boolean,
  resourceId: string,
  now: Date,
) {
  const mfaAge = grant ? now.getTime() - grant.mfaAt.getTime() : Infinity;
  if (!grant || !sessionIsActive || mfaAge < 0 || mfaAge > 600_000 ||
    !allows({ ...subject, staff: { role: grant.role, mfa: true } }, 'review', {
      ownerId: resourceId, blocked: false,
    }))
    throw Error('DENIED');
}

type State = 'SUBMITTED' | 'TRIAGED' | 'UNDER_REVIEW' | 'RESOLVED' | 'APPEALED';
type Action = 'triage' | 'assign' | 'resolve' | 'appeal';

const transitions: Record<Action, { from: readonly State[]; to: State }> = {
  triage: { from: ['SUBMITTED'], to: 'TRIAGED' },
  assign: { from: ['TRIAGED', 'APPEALED'], to: 'UNDER_REVIEW' },
  resolve: { from: ['UNDER_REVIEW'], to: 'RESOLVED' },
  appeal: { from: ['RESOLVED'], to: 'APPEALED' },
};

export function nextModerationState(state: State, action: Action): State {
  const transition = transitions[action];
  if (!transition.from.includes(state)) throw Error('CONFLICT');
  return transition.to;
}

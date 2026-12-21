export * from './admin';
export function ownsResource(actorId: string, ownerId: string | null) {
  return Boolean(actorId) && actorId === ownerId;
}
export function mayUsePlusBenefit(granted: readonly string[], benefit: string) {
  return granted.includes(benefit);
}
export function mayUseFeature(
  account: { state: string; restrictedFeatures: readonly string[] },
  feature: string,
) {
  return (
    account.state === 'ACTIVE' ||
    (account.state === 'RESTRICTED' && !account.restrictedFeatures.includes(feature))
  );
}
export interface AccessRequest {
  readonly actorId: string;
  readonly resourceId: string;
  readonly action: string;
}
export interface ObjectPolicy<T extends AccessRequest = AccessRequest> {
  canAccess(request: T): Promise<boolean>;
}

export type Subject = {
  id: string;
  state: string;
  restrictedFeatures: readonly string[];
  staff?: { role: 'moderator' | 'support' | 'admin'; mfa: boolean };
  community?: { id: string; role: 'member' | 'moderator' | 'admin' | 'owner' };
};
export type Action =
  | 'profile'
  | 'media'
  | 'edit'
  | 'messages'
  | 'calls'
  | 'invites'
  | 'discovery'
  | 'dating'
  | 'crushes'
  | 'stories'
  | 'friends'
  | 'notify'
  | 'review'
  | 'moderate'
  | 'manage';
export type Resource = {
  ownerId: string;
  blocked: boolean;
  muted?: boolean;
  communityId?: string;
  audience?: 'PUBLIC' | 'PRIVATE' | 'FRIENDS';
  friends?: boolean;
};
export function canAccessConversation(
  actor: Subject,
  member: { userId: string; removedAt: Date | null } | null,
  blocked = false,
) {
  return (
    !!member &&
    member.removedAt === null &&
    ownsResource(actor.id, member.userId) &&
    !blocked &&
    mayUseFeature(actor, 'messages')
  );
}
export function canManageConversation(
  actor: Subject,
  member: { userId: string; removedAt: Date | null; role: { access: string } | null },
) {
  return (
    canAccessConversation(actor, member) &&
    (member.role?.access === 'OWNER' || member.role?.access === 'ADMIN')
  );
}

export function canAccessSocialRoom(
  actor: Subject,
  room: { ownerId: string; kind: string; blocked: boolean; banned: boolean },
  facts: {
    adult: boolean;
    friends: boolean;
    invited: boolean;
    community: boolean;
    dating: boolean;
  },
) {
  if (!facts.adult || room.blocked || room.banned || !mayUseFeature(actor, 'voice_rooms'))
    return false;
  if (room.kind === 'SPEED_DATING') return facts.dating && mayUseFeature(actor, 'dating');
  if (ownsResource(actor.id, room.ownerId)) return true;
  switch (room.kind) {
    case 'FRIENDS':
      return facts.friends;
    case 'PRIVATE':
      return facts.invited;
    case 'COMMUNITY':
    case 'UNIVERSITY':
      return facts.community;
    default:
      return ['PUBLIC', 'GAME', 'DISCUSSION', 'SCHEDULED'].includes(room.kind);
  }
}

export function canModerateRoomMember(actorRole: string, targetRole: string) {
  const rank = ['LISTENER', 'SPEAKER', 'MODERATOR', 'CO_HOST', 'HOST'];
  return (
    rank.indexOf(actorRole) >= rank.indexOf('MODERATOR') &&
    rank.includes(targetRole) &&
    rank.indexOf(actorRole) > rank.indexOf(targetRole)
  );
}

export function canAccessCall(actor: Subject, participantId: string | undefined, blocked: boolean) {
  return actor.id === participantId && !blocked && mayUseFeature(actor, 'calls');
}

export function canJoinCallMedia(callState: string, participation: string) {
  return callState === 'ACTIVE' && participation === 'ACCEPTED';
}
export function allows(actor: Subject, action: Action, r: Resource) {
  if (!actor.id || !r.ownerId || r.blocked || !mayUseFeature(actor, action)) return false;
  const self = ownsResource(actor.id, r.ownerId);
  switch (action) {
    case 'edit':
      return self;
    case 'review':
      return !!actor.staff?.mfa && ['admin', 'moderator'].includes(actor.staff.role);
    case 'manage':
    case 'moderate':
      return (
        !!actor.community &&
        actor.community.id === r.communityId &&
        (actor.community.role === 'owner' ||
          actor.community.role === 'admin' ||
          (action === 'moderate' && actor.community.role === 'moderator'))
      );
    case 'notify':
      return !r.muted && !self;
    case 'profile':
    case 'media':
    case 'stories':
      return self || r.audience === 'PUBLIC' || (r.audience === 'FRIENDS' && !!r.friends);
    default:
      return (
        ['messages', 'calls', 'invites', 'discovery', 'dating', 'crushes', 'friends'].includes(
          action,
        ) && !self
      );
  }
}

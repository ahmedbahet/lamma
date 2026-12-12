export function ownsResource(actorId: string, ownerId: string | null) {
  return Boolean(actorId) && actorId === ownerId;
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

import { allows, mayUseFeature, type Subject } from '@lamma/permissions';

export type StoryAccess = {
  ownerId: string;
  audience: 'EVERYONE' | 'FRIENDS' | 'CLOSE_FRIENDS' | 'CUSTOM';
  expiresAt: Date;
  deleteAt: Date;
  deletedAt: Date | null;
};

export function storyDeadline(
  viewer: Subject,
  story: StoryAccess,
  owner: Pick<Subject, 'state' | 'restrictedFeatures'>,
  access: {
    blocked: boolean;
    profileVisible: boolean;
    friends: boolean;
    closeFriends: boolean;
    included: boolean;
    excluded: boolean;
  },
  now = Date.now(),
) {
  const self = viewer.id === story.ownerId;
  const deadline = (self ? story.deleteAt : story.expiresAt).getTime();
  if (
    story.deletedAt ||
    now >= deadline ||
    !mayUseFeature(owner, 'stories') ||
    (!self && (!access.profileVisible || access.excluded))
  )
    return null;
  const audienceAllowed = {
    EVERYONE: true,
    FRIENDS: access.friends,
    CLOSE_FRIENDS: access.friends && access.closeFriends,
    CUSTOM: access.included,
  }[story.audience];
  return allows(viewer, 'stories', {
    ownerId: story.ownerId,
    blocked: access.blocked,
    audience: audienceAllowed ? 'PUBLIC' : 'PRIVATE',
  })
    ? deadline
    : null;
}

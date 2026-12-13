import type { Transaction } from '@lamma/database';
import { storyCard } from '@lamma/validation';
import { actor, areFriends } from '../profiles/profiles.repository';
import { allows } from '@lamma/permissions';
import { storyDeadline } from './stories.policy';

export async function readStory(db: Transaction, viewerId: string, id: string) {
  const story = await db.story.findUnique({
    where: { id },
    include: {
      owner: {
        select: {
          state: true,
          restrictedFeatures: true,
          profile: { select: { displayName: true, username: true, privacy: true } },
          outgoingBlocks: { where: { targetId: viewerId }, select: { targetId: true } },
          incomingBlocks: { where: { ownerId: viewerId }, select: { ownerId: true } },
          closeFriends: { where: { friendId: viewerId }, select: { friendId: true } },
        },
      },
      recipients: { where: { userId: viewerId } },
      exclusions: { where: { userId: viewerId } },
      poll: { select: { question: true, options: true } },
      media: { select: { asset: { select: { id: true, video: true, state: true } } } },
    },
  });
  if (!story?.owner.profile) throw Error('NOT_FOUND');
  const profile = story.owner.profile;
  const [viewer, friends] = await Promise.all([
    actor(db, viewerId),
    areFriends(db, viewerId, story.ownerId),
  ]);
  const blocked = Boolean(story.owner.incomingBlocks.length || story.owner.outgoingBlocks.length);
  const deadline = storyDeadline(viewer, story, story.owner, {
    blocked,
    friends,
    profileVisible: allows(viewer, 'profile', {
      ownerId: story.ownerId,
      audience: profile.privacy?.audience ?? 'PUBLIC',
      blocked,
      friends,
    }),
    closeFriends: !!story.owner.closeFriends.length,
    included: !!story.recipients.length,
    excluded: !!story.exclusions.length,
  });
  if (deadline === null) throw Error('NOT_FOUND');
  const media = story.media?.asset;
  const card = storyCard.parse({
    id,
    owner: { id: story.ownerId, displayName: profile.displayName, username: profile.username },
    publishedAt: story.publishedAt.toISOString(),
    expiresAt: story.expiresAt.toISOString(),
    deleteAt: story.deleteAt.toISOString(),
    text: story.text,
    background: story.background,
    sticker: story.sticker,
    poll: story.poll,
    media: media?.state === 'READY' ? { id: media.id, variant: media.video ? 'video' : 'display' } : null,
  });
  return { card, deadline };
}

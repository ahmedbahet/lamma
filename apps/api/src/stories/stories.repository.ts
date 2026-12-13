import type { Transaction } from '@lamma/database';
import { storyCard, storySticker, type PageQuery } from '@lamma/validation';
import { actor, areFriends } from '../profiles/profiles.repository';
import { allows, mayUseFeature } from '@lamma/permissions';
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
      poll: {
        select: {
          question: true,
          options: true,
          votes: { where: { userId: viewerId }, select: { choice: true } },
        },
      },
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
  const sticker = storySticker.nullable().parse(story.sticker);
  const roomVisible =
    sticker?.kind !== 'room' ||
    !!(await db.gameRoom.findFirst({
      where: {
        id: sticker.roomId,
        creatorId: story.ownerId,
        kind: 'PUBLIC_CASUAL',
        phase: 'LOBBY',
      },
      select: { id: true },
    }));
  if (deadline <= Date.now()) throw Error('NOT_FOUND');
  const card = storyCard.parse({
    id,
    isOwner: viewerId === story.ownerId,
    voted: story.poll?.votes[0]?.choice ?? null,
    owner: { id: story.ownerId, displayName: profile.displayName, username: profile.username },
    publishedAt: story.publishedAt.toISOString(),
    expiresAt: story.expiresAt.toISOString(),
    deleteAt: story.deleteAt.toISOString(),
    text: story.text,
    background: story.background,
    sticker: roomVisible ? sticker : null,
    poll: story.poll ? { question: story.poll.question, options: story.poll.options } : null,
    media:
      media?.state === 'READY'
        ? { id: media.id, variant: media.video ? 'video' : 'display' }
        : null,
  });
  return { card, deadline };
}

export async function archive(db: Transaction, ownerId: string, query: PageQuery) {
  if (!mayUseFeature(await actor(db, ownerId), 'stories')) throw Error('DENIED');
  const now = new Date();
  const anchor = query.cursor
    ? await db.story.findFirst({
        where: { id: query.cursor, ownerId },
        select: { id: true, publishedAt: true },
      })
    : null;
  if (query.cursor && !anchor) throw Error('NOT_FOUND');
  const rows = await db.story.findMany({
    where: {
      ownerId,
      expiresAt: { lte: now },
      deleteAt: { gt: now },
      deletedAt: null,
      ...(anchor && {
        OR: [
          { publishedAt: { lt: anchor.publishedAt } },
          { publishedAt: anchor.publishedAt, id: { lt: anchor.id } },
        ],
      }),
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    select: { id: true },
  });
  const items = await Promise.all(
    rows.slice(0, query.limit).map(async ({ id }) => {
      try {
        return (await readStory(db, ownerId, id)).card;
      } catch (error) {
        if (error instanceof Error && error.message === 'NOT_FOUND') return null;
        throw error;
      }
    }),
  );
  return {
    items: items.filter((item) => item !== null),
    nextCursor: rows.length > query.limit ? (rows[query.limit - 1]?.id ?? null) : null,
  };
}

export async function deleteStory(db: Transaction, ownerId: string, id: string) {
  const subject = await actor(db, ownerId);
  if (!allows(subject, 'edit', { ownerId, blocked: false })) throw Error('DENIED');
  await db.story.updateMany({
    where: { id, ownerId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
}

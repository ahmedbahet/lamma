import type { Transaction } from '@lamma/database';
import { allows, mayUseFeature } from '@lamma/permissions';
import { context, lockPairs } from '../messaging/messaging.policy';
import { openDirect } from '../messaging/conversations.repository';
import { commitMessage } from '../messaging/messaging.repository';
import { roomAction } from '../games/games.repository';
import { actor, areFriends } from '../profiles/profiles.repository';
import { readStory } from './stories.repository';
import type { StoryAction } from '@lamma/validation';
import { enqueueReport } from '../safety/reports.repository';

export async function interactWithStory(
  tx: Transaction,
  viewer: string,
  id: string,
  input: StoryAction,
) {
  await tx.$queryRaw`SELECT id FROM stories WHERE id = ${id}::uuid FOR UPDATE`;
  const { card } = await readStory(tx, viewer, id);
  if (viewer === card.owner.id) {
    if (input.op === 'view') return { ok: true as const };
    throw Error('DENIED');
  }

  const identity = { storyId: id, userId: viewer };
  const key = { storyId_userId: identity };
  switch (input.op) {
    case 'view':
      await tx.storyView.upsert({ where: key, create: identity, update: {} });
      break;
    case 'react':
      await tx.storyReaction.upsert({
        where: key,
        create: { ...identity, emoji: input.emoji },
        update: { emoji: input.emoji },
      });
      break;
    case 'vote':
      if (!card.poll || input.choice >= card.poll.options.length) throw Error('INVALID_INPUT');
      await tx.storyPollVote.upsert({
        where: key,
        create: { ...identity, choice: input.choice },
        update: {},
      });
      break;
    case 'report': {
      const key = { storyId: id, reporterId: viewer };
      await tx.storyReport.upsert({
        where: { storyId_reporterId: key },
        create: { ...key, reason: input.reason },
        update: {},
      });
      await enqueueReport(tx, {
        source: 'story', sourceKey: id + ':' + viewer, reporterId: viewer,
        subjectId: id,
      });
      break;
    }
    case 'mute':
      await tx.userMute.upsert({
        where: { ownerId_targetId: { ownerId: viewer, targetId: card.owner.id } },
        create: { ownerId: viewer, targetId: card.owner.id },
        update: {},
      });
      break;
    case 'reply': {
      await lockPairs(tx, viewer, [card.owner.id]);
      await readStory(tx, viewer, id);
      const { id: chatId } = await openDirect(tx, viewer, { userId: card.owner.id });
      const access = await context(tx, viewer, chatId, true);
      await commitMessage(
        tx,
        viewer,
        { clientId: input.clientId, text: input.text },
        access,
        false,
        { kind: 'storyReply', id },
      );
      return { ok: true as const, chatId };
    }
    case 'join': {
      if (card.sticker?.kind !== 'room') throw Error('NOT_FOUND');
      const roomId = card.sticker.roomId;
      await roomAction(tx, viewer, roomId, { op: 'join' });
      return { ok: true as const, roomId };
    }
  }
  return { ok: true as const };
}

export async function storyInsights(db: Transaction, ownerId: string, id: string) {
  const { card } = await readStory(db, ownerId, id);
  if (card.owner.id !== ownerId) throw Error('NOT_FOUND');
  const [views, reactions, votes, recent, subject] = await Promise.all([
    db.storyView.count({ where: { storyId: id } }),
    db.storyReaction.groupBy({ by: ['emoji'], where: { storyId: id }, _count: { _all: true } }),
    db.storyPollVote.groupBy({ by: ['choice'], where: { storyId: id }, _count: { _all: true } }),
    db.storyView.findMany({
      where: {
        storyId: id,
        user: {
          state: { in: ['ACTIVE', 'RESTRICTED'] },
          incomingBlocks: { none: { ownerId } },
          outgoingBlocks: { none: { targetId: ownerId } },
        },
      },
      orderBy: [{ viewedAt: 'desc' }, { userId: 'asc' }],
      take: 50,
      include: { user: { include: { profile: { include: { privacy: true } } } } },
    }),
    actor(db, ownerId),
  ]);
  const viewers = await Promise.all(
    recent.map(async ({ user, viewedAt }) => {
      if (
        !user.profile ||
        !mayUseFeature(user, 'stories') ||
        !allows(subject, 'profile', {
          ownerId: user.id,
          blocked: false,
          audience: user.profile.privacy?.audience ?? 'PUBLIC',
          friends: await areFriends(db, ownerId, user.id),
        })
      )
        return null;
      return { displayName: user.profile.displayName, viewedAt: viewedAt.toISOString() };
    }),
  );
  return {
    views,
    reactions: reactions.map(({ emoji, _count }) => ({ emoji, count: _count._all })),
    votes:
      card.poll?.options.map((option, choice) => ({
        option,
        count: votes.find((vote) => vote.choice === choice)?._count._all ?? 0,
      })) ?? [],
    viewers: viewers.filter((viewer) => viewer !== null),
  };
}

import type { Transaction } from '@lamma/database';
import { allows, mayUseFeature } from '@lamma/permissions';
import type { ValidStoryPublish } from '@lamma/validation';
import { actor, areFriends } from '../profiles/profiles.repository';
import { storyDay, storyRetention } from './story-retention';

export async function publishStory(tx: Transaction, ownerId: string, input: ValidStoryPublish) {
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
  if (!mayUseFeature(await actor(tx, ownerId), 'stories')) throw Error('DENIED');
  const key = { ownerId, clientId: input.clientId };
  const existing = await tx.story.findUnique({
    where: { ownerId_clientId: key },
    select: { id: true, deletedAt: true },
  });
  if (existing && !existing.deletedAt) return { id: existing.id };
  const publishedAt = new Date();
  if (existing || (await tx.storyPublication.findUnique({ where: { ownerId_clientId: key } })))
    throw Error('CONFLICT');
  if (
    (await tx.storyPublication.count({
      where: { ownerId, publishedAt: { gt: new Date(publishedAt.getTime() - storyDay) } },
    })) >= 20
  )
    throw Error('RATE_LIMITED');

  const targets = [...new Set([...input.recipients, ...input.exclusions])];
  if (
    targets.includes(ownerId) ||
    (await tx.user.count({
      where: { id: { in: targets }, state: { in: ['ACTIVE', 'RESTRICTED'] } },
    })) !== targets.length
  )
    throw Error('INVALID_INPUT');
  if (input.assetId) {
    await tx.$queryRaw`SELECT 1 FROM media_assets WHERE id = ${input.assetId}::uuid FOR UPDATE`;
    const asset = await tx.mediaAsset.findFirst({
      where: { id: input.assetId, ownerId, storyOnly: true, state: 'READY', storyMedia: null },
      select: { id: true },
    });
    if (!asset) throw Error('NOT_FOUND');
  }
  if (
    input.sticker?.kind === 'room' &&
    !(await tx.gameRoom.findFirst({
      where: {
        id: input.sticker.roomId,
        creatorId: ownerId,
        kind: 'PUBLIC_CASUAL',
        phase: 'LOBBY',
      },
    }))
  )
    throw Error('NOT_FOUND');
  if (
    input.sticker?.kind === 'game' &&
    !(await tx.gameDefinition.findFirst({
      where: { slug: input.sticker.slug, enabled: true },
    }))
  )
    throw Error('NOT_FOUND');

  await tx.storyPublication.create({ data: { ...key, publishedAt } });
  return tx.story.create({
    data: {
      ...key,
      ...storyRetention(publishedAt),
      audience: input.audience,
      text: input.text,
      background: input.background,
      sticker: input.sticker,
      ...(input.assetId && { media: { create: { assetId: input.assetId } } }),
      ...(input.poll && { poll: { create: input.poll } }),
      recipients: { createMany: { data: input.recipients.map((userId) => ({ userId })) } },
      exclusions: { createMany: { data: input.exclusions.map((userId) => ({ userId })) } },
    },
    select: { id: true },
  });
}

export async function closeFriendIds(db: Transaction, ownerId: string) {
  if (!mayUseFeature(await actor(db, ownerId), 'stories')) throw Error('DENIED');
  const rows = await db.closeFriend.findMany({ where: { ownerId }, select: { friendId: true } });
  return rows.map(({ friendId }) => friendId);
}

export async function setCloseFriend(
  tx: Transaction,
  ownerId: string,
  friendId: string,
  enabled: boolean,
) {
  const subject = await actor(tx, ownerId);
  if (!mayUseFeature(subject, 'stories')) throw Error('DENIED');
  if (!enabled) {
    await tx.closeFriend.deleteMany({ where: { ownerId, friendId } });
    return;
  }
  const [friends, blocked] = await Promise.all([
    areFriends(tx, ownerId, friendId),
    tx.userBlock.findFirst({
      where: {
        OR: [
          { ownerId, targetId: friendId },
          { ownerId: friendId, targetId: ownerId },
        ],
      },
    }),
  ]);
  if (!friends || !allows(subject, 'friends', { ownerId: friendId, blocked: !!blocked }))
    throw Error('NOT_FOUND');
  const data = { ownerId, friendId };
  await tx.closeFriend.upsert({ where: { ownerId_friendId: data }, create: data, update: {} });
}

import { areFriends, readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
import type { Transaction } from '@lamma/database';
import { allows, canAccessConversation, mayUseFeature } from '@lamma/permissions';
import { actor } from '../profiles/profiles.repository';
export async function authorize(db: Transaction, ownerId: string) {
  if (!allows(await actor(db, ownerId), 'media', { ownerId, blocked: false }))
    throw Error('DENIED');
}
export async function reserve(db: Transaction, ownerId: string, key: string, bytes: number) {
  await db.$queryRaw`SELECT 1 FROM users WHERE id=${ownerId}::uuid FOR UPDATE`;
  await authorize(db, ownerId);
  const previous = await db.mediaAsset.findUnique({ where: { ownerId_key: { ownerId, key } } });
  if (previous) {
    if (
      previous.bytes !== bytes ||
      previous.state !== 'UPLOAD_PENDING' ||
      Date.now() - previous.createdAt.getTime() > 23 * 3600000
    )
      throw Error('CONFLICT');
    return previous;
  }
  const count = await db.mediaAsset.count({
    where: { ownerId, createdAt: { gte: new Date(Date.now() - 86400000) } },
  });
  if (count >= 60) throw Error('RATE_LIMITED');
  return db.mediaAsset.create({ data: { ownerId, key, bytes } });
}
export async function owned(db: Transaction, ownerId: string, id: string) {
  await authorize(db, ownerId);
  const asset = await db.mediaAsset.findFirst({ where: { ownerId, id } });
  if (!asset) throw Error('NOT_FOUND');
  return asset;
}
export function finish(db: Transaction, id: string, format: string | null, digest: string) {
  return db.mediaAsset.updateMany({
    where: { id, state: 'UPLOAD_PENDING' },
    data: { format, digest, state: format ? 'UPLOADED' : 'REJECTED' },
  });
}

export async function canRead(db: Transaction, viewer: string, id: string) {
  const asset = await db.mediaAsset.findFirst({
    where: { id, state: 'READY' },
    include: {
      photo: true,
      owner: {
        select: {
          state: true,
          restrictedFeatures: true,
          profile: { select: { username: true } },
        },
      },
    },
  });
  const a = await actor(db, viewer);
  const friends = asset ? await areFriends(db, viewer, asset.ownerId) : false;
  if (asset && viewer !== asset.ownerId) {
    const group = await db.conversationMember.findFirst({
      where: { userId: viewer, removedAt: null, conversation: { kind: 'GROUP', avatarId: id } },
      select: { userId: true, removedAt: true },
    });
    if (group && mayUseFeature(asset.owner, 'media')) {
      const blocked = await db.userBlock.findFirst({
        where: {
          OR: [
            { ownerId: viewer, targetId: asset.ownerId },
            { ownerId: asset.ownerId, targetId: viewer },
          ],
        },
      });
      if (
        canAccessConversation(a, group, !!blocked) &&
        allows(a, 'media', { ownerId: asset.ownerId, blocked: !!blocked, audience: 'PUBLIC' })
      )
        return;
    }
    const granted = await db.$queryRaw<{ id: string }[]>`
      SELECT c.id FROM communities c
      JOIN community_members m ON m.community_id = c.id AND m.user_id = ${viewer}::uuid
      WHERE NOT EXISTS (SELECT 1 FROM community_bans b WHERE b.community_id = c.id AND b.user_id = ${viewer}::uuid)
      AND EXISTS (SELECT 1 FROM users u JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_privacy_settings v ON v.user_id=u.id WHERE u.id=c.creator_id AND u.state IN ('ACTIVE','RESTRICTED') AND (u.id=${viewer}::uuid OR COALESCE(v.audience::text,'PUBLIC')='PUBLIC' OR (v.audience='FRIENDS' AND EXISTS (SELECT 1 FROM friendships f WHERE f.low_id=LEAST(u.id,${viewer}::uuid) AND f.high_id=GREATEST(u.id,${viewer}::uuid)))))
      AND EXISTS (SELECT 1 FROM users u JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_privacy_settings v ON v.user_id=u.id WHERE u.id=${asset.ownerId}::uuid AND u.state IN ('ACTIVE','RESTRICTED') AND (u.id=${viewer}::uuid OR COALESCE(v.audience::text,'PUBLIC')='PUBLIC' OR (v.audience='FRIENDS' AND EXISTS (SELECT 1 FROM friendships f WHERE f.low_id=LEAST(u.id,${viewer}::uuid) AND f.high_id=GREATEST(u.id,${viewer}::uuid)))))
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id = ${viewer}::uuid AND b.target_id IN (c.creator_id, ${asset.ownerId}::uuid)) OR (b.target_id = ${viewer}::uuid AND b.owner_id IN (c.creator_id, ${asset.ownerId}::uuid)))
      AND (c.image_id = ${id}::uuid OR c.cover_id = ${id}::uuid OR EXISTS (SELECT 1 FROM community_posts p WHERE p.community_id = c.id AND p.author_id = ${asset.ownerId}::uuid AND p.removed_at IS NULL AND p.kind = 'PHOTO' AND p.payload->>'assetId' = ${id})) LIMIT 1`;
    if (
      granted.length &&
      allows(a, 'media', { ownerId: asset.ownerId, blocked: false, audience: 'PUBLIC' })
    )
      return;
  }
  if (
    !asset ||
    !allows(a, 'media', {
      ownerId: asset.ownerId,
      blocked: false,
      audience: asset.photo?.audience ?? 'PRIVATE',
      friends,
    })
  )
    throw Error('NOT_FOUND');
  if (viewer === asset.ownerId) return;
  const username = asset.owner.profile?.username;
  if (!username || !asset.photo) throw Error('NOT_FOUND');
  const p = await readProfile(db, viewer, username);
  if (
    !p ||
    p.userId !== asset.ownerId ||
    !access(a, p, undefined, friends) ||
    !access(a, p, asset.photo.slot === 0 ? 'avatar' : 'gallery', friends)
  )
    throw Error('NOT_FOUND');
}

import { readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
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
    include: { photo: true, owner: { select: { profile: { select: { username: true } } } } },
  });
  const a = await actor(db, viewer);
  if (
    !asset ||
    !allows(a, 'media', {
      ownerId: asset.ownerId,
      blocked: false,
      audience: asset.photo?.audience ?? 'PRIVATE',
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
    !access(a, p) ||
    !access(a, p, asset.photo.slot === 0 ? 'avatar' : 'gallery')
  )
    throw Error('NOT_FOUND');
}

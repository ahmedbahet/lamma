import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import type { FriendRequestCreate } from '@lamma/validation';
import { acceptsInteraction } from '../settings/interaction-settings.repository';

const DAY = 86400000;
export function pair(a: string, b: string) {
  if (a === b) throw Error('DENIED');
  return a < b ? { lowId: a, highId: b } : { lowId: b, highId: a };
}
async function lock(tx: Transaction, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
}
export function lockFriendPair(tx: Transaction, ids: ReturnType<typeof pair>) {
  return lock(tx, 'friend-pair:' + ids.lowId + ':' + ids.highId);
}
async function permitted(tx: Transaction, actorId: string, targetId: string) {
  const [actor, target, blocked] = await Promise.all([
    tx.user.findUnique({
      where: { id: actorId },
      select: { id: true, state: true, restrictedFeatures: true },
    }),
    tx.user.findUnique({
      where: { id: targetId },
      select: { state: true, profile: { select: { privacy: true } } },
    }),
    tx.userBlock.count({
      where: {
        OR: [
          { ownerId: actorId, targetId },
          { ownerId: targetId, targetId: actorId },
        ],
      },
    }),
  ]);
  if (
    !actor ||
    !target?.profile ||
    !['ACTIVE', 'RESTRICTED'].includes(target.state) ||
    (target.profile.privacy?.audience ?? 'PUBLIC') !== 'PUBLIC' ||
    !allows(actor, 'friends', { ownerId: targetId, blocked: !!blocked })
  )
    throw Error('NOT_FOUND');
}
function view(r: {
  id: string;
  senderId: string;
  recipientId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';
  createdAt: Date;
  expiresAt: Date;
}) {
  return {
    id: r.id,
    senderId: r.senderId,
    recipientId: r.recipientId,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  };
}
const select = {
  id: true,
  senderId: true,
  recipientId: true,
  status: true,
  createdAt: true,
  expiresAt: true,
} as const;
export async function createRequest(
  tx: Transaction,
  actorId: string,
  input: FriendRequestCreate,
  now = new Date(),
) {
  const ids = pair(actorId, input.userId);
  await lock(tx, 'friend-sender:' + actorId);
  await lock(tx, 'friend-pair:' + ids.lowId + ':' + ids.highId);
  await permitted(tx, actorId, input.userId);
  const existing = await tx.friendRequest.findUnique({ where: { requestId: input.requestId } });
  if (existing) {
    if (existing.senderId !== actorId || existing.recipientId !== input.userId)
      throw Error('CONFLICT');
    if (existing.status === 'PENDING' && existing.expiresAt <= now)
      return view(
        await tx.friendRequest.update({
          where: { id: existing.id },
          data: { status: 'EXPIRED', updatedAt: now },
        }),
      );
    return view(existing);
  }
  if (!(await acceptsInteraction(tx, actorId, input.userId, 'friendRequests'))) throw Error('NOT_FOUND');
  await tx.friendRequest.updateMany({
    where: { ...ids, status: 'PENDING', expiresAt: { lte: now } },
    data: { status: 'EXPIRED', updatedAt: now },
  });
  if (await tx.friendship.findUnique({ where: { lowId_highId: ids } })) throw Error('CONFLICT');
  const previous = await tx.friendRequest.findFirst({ where: ids, orderBy: { createdAt: 'desc' } });
  if (
    previous?.status === 'PENDING' ||
    (previous?.status === 'DECLINED' &&
      previous.senderId === actorId &&
      previous.updatedAt.getTime() > now.getTime() - DAY)
  )
    throw Error('CONFLICT');
  if (
    (await tx.friendRequest.count({
      where: { senderId: actorId, createdAt: { gt: new Date(now.getTime() - DAY) } },
    })) >= 20
  )
    throw Error('RATE_LIMITED');
  return view(
    await tx.friendRequest.create({
      data: {
        ...ids,
        requestId: input.requestId,
        senderId: actorId,
        recipientId: input.userId,
        expiresAt: new Date(now.getTime() + 7 * DAY),
        createdAt: now,
        updatedAt: now,
      },
      select,
    }),
  );
}
export async function respondRequest(
  tx: Transaction,
  actorId: string,
  id: string,
  action: 'accept' | 'decline' | 'cancel',
  now = new Date(),
) {
  const initial = await tx.friendRequest.findUnique({ where: { id } });
  if (!initial || ![initial.senderId, initial.recipientId].includes(actorId))
    throw Error('NOT_FOUND');
  await lock(tx, 'friend-pair:' + initial.lowId + ':' + initial.highId);
  const r = await tx.friendRequest.findUniqueOrThrow({ where: { id } });
  if ((action === 'cancel' ? r.senderId : r.recipientId) !== actorId) throw Error('NOT_FOUND');
  await permitted(tx, actorId, actorId === r.senderId ? r.recipientId : r.senderId);
  const status = action === 'accept' ? 'ACCEPTED' : action === 'decline' ? 'DECLINED' : 'CANCELLED';
  if (r.status === status) return view(r);
  if (r.status !== 'PENDING') throw Error('CONFLICT');
  if (r.expiresAt <= now)
    return view(
      await tx.friendRequest.update({
        where: { id },
        data: { status: 'EXPIRED', updatedAt: now },
        select,
      }),
    );
  if (status === 'ACCEPTED')
    await tx.friendship.upsert({
      where: { lowId_highId: { lowId: r.lowId, highId: r.highId } },
      create: { lowId: r.lowId, highId: r.highId },
      update: {},
    });
  return view(
    await tx.friendRequest.update({ where: { id }, data: { status, updatedAt: now }, select }),
  );
}
export async function requests(tx: Transaction, actorId: string, cursor?: string) {
  await tx.friendRequest.updateMany({
    where: {
      ...(cursor ? { id: { gt: cursor } } : {}),
      OR: [{ senderId: actorId }, { recipientId: actorId }],
      status: 'PENDING',
      expiresAt: { lte: new Date() },
    },
    data: { status: 'EXPIRED' },
  });
  const blocked = await blockedIds(tx, actorId);
  const rows = await tx.friendRequest.findMany({
    where: {
      OR: [
        { senderId: actorId, recipientId: { notIn: blocked } },
        { recipientId: actorId, senderId: { notIn: blocked } },
      ],
    },
    select,
    orderBy: { id: 'asc' },
    take: 50,
  });
  return rows.map(view);
}
export async function friends(tx: Transaction, actorId: string, cursor?: string) {
  const after = cursor ?? null;
  const rows = await tx.$queryRaw<{ userId: string; createdAt: Date }[]>`
    SELECT CASE WHEN f.low_id=${actorId}::uuid THEN f.high_id ELSE f.low_id END AS "userId", f.created_at AS "createdAt"
    FROM friendships f WHERE (f.low_id=${actorId}::uuid OR f.high_id=${actorId}::uuid)
    AND (${after}::uuid IS NULL OR CASE WHEN f.low_id=${actorId}::uuid THEN f.high_id ELSE f.low_id END > ${after}::uuid)
    AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=f.low_id AND b.target_id=f.high_id) OR (b.owner_id=f.high_id AND b.target_id=f.low_id))
    ORDER BY "userId" LIMIT 50`;
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
async function blockedIds(tx: Transaction, actorId: string) {
  const edges = await tx.userBlock.findMany({
    where: { OR: [{ ownerId: actorId }, { targetId: actorId }] },
  });
  return edges.map((edge) => (edge.ownerId === actorId ? edge.targetId : edge.ownerId));
}
export async function block(tx: Transaction, actorId: string, targetId: string) {
  const ids = pair(actorId, targetId);
  await lockFriendPair(tx, ids);
  const actor = await tx.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (!allows(actor, 'friends', { ownerId: targetId, blocked: false })) throw Error('DENIED');
  if (!(await tx.user.findUnique({ where: { id: targetId }, select: { id: true } })))
    throw Error('NOT_FOUND');
  await tx.userBlock.upsert({
    where: { ownerId_targetId: { ownerId: actorId, targetId } },
    create: { ownerId: actorId, targetId },
    update: {},
  });
  await tx.friendship.deleteMany({ where: ids });
  await tx.friendRequest.updateMany({
    where: { ...ids, status: 'PENDING' },
    data: { status: 'CANCELLED' },
  });
  return { blocked: true };
}
export async function unblock(tx: Transaction, actorId: string, targetId: string) {
  const ids = pair(actorId, targetId);
  await lockFriendPair(tx, ids);
  await tx.userBlock.deleteMany({ where: { ownerId: actorId, targetId } });
  return { unblocked: true as const };
}
export async function unfriend(tx: Transaction, actorId: string, targetId: string) {
  const ids = pair(actorId, targetId);
  await lock(tx, 'friend-pair:' + ids.lowId + ':' + ids.highId);
  await tx.friendship.deleteMany({ where: ids });
  return { removed: true };
}

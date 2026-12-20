import type { Transaction } from '@lamma/database';
import type { LiveKit } from '@lamma/livekit';
import { enqueueMediaControl, removalPending } from '@lamma/livekit/control';
import { featureEnabled } from '@lamma/config';
import { allows, canAccessSocialRoom } from '@lamma/permissions';
import type { SocialRoomCreate } from '@lamma/validation';
import { pair } from '../friendships/friendships.repository';
import { datingAccount, lockDatingAccount } from '../dating/dating.repository';
import { enrollmentState } from '../dating/dating.policy';
import { canQueueBlindDate } from '../dating/blind-date.repository';
import { visiblePage, type PageQuery } from '../social-pagination';
import { eligibleRoomAdult, isRoomStaff } from './social-rooms.policy';
import { enqueueReport } from '../safety/reports.repository';
import { acceptsInteraction } from '../settings/interaction-settings.repository';

export const maxRoomListeners = 100;
export const maxRoomSpeakers = 12;
export const roomMediaName = (id: string) => 'room-' + id;
export const activeRoomMember = { joinedAt: { not: null }, leftAt: null } as const;

export async function endModeratedRoom(tx: Transaction, id: string, now: Date) {
  const ended = await tx.socialRoom.updateMany({ where: { id, endedAt: null }, data: { endedAt: now } });
  if (!ended.count) return;
  await tx.socialRoomMember.updateMany({ where: { roomId: id, ...activeRoomMember }, data: { leftAt: now } });
  await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id } });
  await enqueueMediaControl(tx, id, { op: 'close', room: roomMediaName(id) });
}

export async function disconnectAccountRooms(
  tx: Transaction, userId: string, now: Date, datingOnly: boolean,
) {
  const rooms = await tx.socialRoom.findMany({
    where: {
      endedAt: null,
      ...(datingOnly ? { kind: 'SPEED_DATING' } : {}),
      OR: [{ ownerId: userId }, { members: { some: { userId, ...activeRoomMember } } }],
    },
    orderBy: { id: 'asc' },
    select: { id: true, ownerId: true },
  });
  for (const { id, ownerId } of rooms) {
    await tx.$queryRaw`SELECT id FROM social_rooms WHERE id = ${id}::uuid FOR UPDATE`;
    if (userId === ownerId) {
      await endModeratedRoom(tx, id, now);
      continue;
    }
    const members = await tx.socialRoomMember.updateMany({
      where: { roomId: id, ...activeRoomMember, userId },
      data: { leftAt: now },
    });
    if (!members.count) continue;
    await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id, userId } });
    await enqueueMediaControl(tx, id, { op: 'remove', room: roomMediaName(id), identity: userId });
  }
}

const accountFields = {
  id: true,
  state: true,
  restrictedFeatures: true,
  profile: { select: { birthDate: true, displayName: true } },
} as const;
const roomRelations = { owner: { select: accountFields }, schedule: true } as const;
export type RoomScope = 'social' | 'dating';

export function lockSpeedDatingMembership(tx: Transaction) {
  if (!featureEnabled('dating')) return;
  return tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('speed-dating-membership',0))`;
}

export async function eligibleSpeedDating(tx: Transaction, id: string) {
  if (!featureEnabled('dating')) return false;
  const account = await datingAccount(tx, id);
  return (
    !!account &&
    enrollmentState(account, 'mock', new Date()).eligible &&
    !!(await canQueueBlindDate(tx, id))
  );
}

export function roomActor(tx: Transaction, id: string) {
  return tx.user.findUnique({ where: { id }, select: accountFields });
}

export async function mediaBlocked(tx: Transaction, id: string, peers: string[]) {
  return !!(await tx.userBlock.findFirst({
    where: {
      OR: [
        { ownerId: id, targetId: { in: peers } },
        { targetId: id, ownerId: { in: peers } },
      ],
    },
    select: { ownerId: true },
  }));
}

async function authorizedCommunity(tx: Transaction, communityId: string, userId: string) {
  const where = { communityId_userId: { communityId, userId } };
  const [member, ban] = await Promise.all([
    tx.communityMember.findUnique({ where }),
    tx.communityBan.findUnique({ where }),
  ]);
  return !!member && !ban;
}

export async function roomContext(
  tx: Transaction,
  userId: string,
  id: string,
  lock = false,
  scope: RoomScope = 'social',
) {
  if (lock) await tx.$queryRaw`SELECT id FROM social_rooms WHERE id = ${id}::uuid FOR UPDATE`;
  const [room, actor] = await Promise.all([
    tx.socialRoom.findUnique({ where: { id }, include: roomRelations }),
    roomActor(tx, userId),
  ]);
  if (!room || !actor || !eligibleRoomAdult(room.owner)) throw Error('NOT_FOUND');
  const dating = room.kind === 'SPEED_DATING';
  if (dating !== (scope === 'dating')) throw Error('NOT_FOUND');
  if (
    dating &&
    (!(await eligibleSpeedDating(tx, userId)) ||
      (room.ownerId !== userId && !(await eligibleSpeedDating(tx, room.ownerId))))
  )
    throw Error('NOT_FOUND');
  const where = { roomId_userId: { roomId: id, userId } };
  const [member, ban, blocked, friends, community] = await Promise.all([
    tx.socialRoomMember.findUnique({ where, include: { role: true } }),
    tx.socialRoomBan.findUnique({ where }),
    mediaBlocked(tx, userId, [room.ownerId]),
    room.kind === 'FRIENDS' && room.ownerId !== userId
      ? tx.friendship.findUnique({ where: { lowId_highId: pair(userId, room.ownerId) } })
      : null,
    room.communityId ? authorizedCommunity(tx, room.communityId, userId) : false,
  ]);
  if (
    !canAccessSocialRoom(
      actor,
      { ...room, banned: !!ban, blocked },
      {
        adult: eligibleRoomAdult(actor),
        friends: !!friends,
        invited: !!member?.invitedAt,
        community,
        dating,
      },
    ) ||
    (room.communityId && !community)
  )
    throw Error('NOT_FOUND');
  return { room, member, actor };
}

export type RoomContext = Awaited<ReturnType<typeof roomContext>>;

export function activeMember(context: RoomContext) {
  const { room, member } = context;
  if (room.endedAt || !member?.joinedAt || member.leftAt || !member.role) throw Error('NOT_FOUND');
  return member.role.access;
}

export async function roomCounts(tx: Transaction, roomId: string) {
  const where = { roomId, ...activeRoomMember };
  const [listeners, speakers] = await Promise.all([
    tx.socialRoomMember.count({ where: { ...where, role: { access: 'LISTENER' } } }),
    tx.socialRoomMember.count({ where: { ...where, role: { access: { not: 'LISTENER' } } } }),
  ]);
  return { listeners, speakers, maxListeners: maxRoomListeners, maxSpeakers: maxRoomSpeakers };
}

async function card(tx: Transaction, { room, member }: RoomContext) {
  return {
    id: room.id,
    title: room.title,
    description: room.description,
    kind: room.kind,
    language: room.language,
    owner: {
      id: room.ownerId,
      displayName: room.owner.profile!.displayName,
      role: 'HOST' as const,
    },
    locked: room.locked,
    chatEnabled: room.chatEnabled,
    startsAt: room.schedule?.startsAt.toISOString() ?? null,
    endedAt: room.endedAt?.toISOString() ?? null,
    ...(await roomCounts(tx, room.id)),
    registered: !!member?.registeredAt,
    joined: !room.endedAt && !!member?.joinedAt && !member.leftAt,
    role: member?.role?.access ?? null,
  };
}

export async function listRooms(
  tx: Transaction,
  userId: string,
  query: PageQuery,
  list: 'live' | 'scheduled' | 'history',
  scope: RoomScope = 'social',
) {
  const now = new Date();
  return visiblePage(
    query,
    (cursor) =>
      tx.socialRoom.findMany({
        where: {
          kind: scope === 'dating' ? 'SPEED_DATING' : { not: 'SPEED_DATING' },
          id: cursor ? { lt: cursor } : undefined,
          ...(list === 'history'
            ? { members: { some: { userId, joinedAt: { not: null } } } }
            : { endedAt: null }),
          ...(list === 'scheduled' ? { schedule: { startsAt: { gt: now } } } : {}),
          ...(list === 'live'
            ? {
                OR: [{ schedule: null }, { schedule: { startsAt: { lte: now } } }],
                members: scope === 'social' ? { some: activeRoomMember } : undefined,
              }
            : {}),
        },
        select: { id: true },
        orderBy: { id: 'desc' },
        take: 50,
      }),
    (row) => row.id,
    async ({ id }) => {
      try {
        return await card(tx, await roomContext(tx, userId, id, false, scope));
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'NOT_FOUND') throw error;
        return undefined;
      }
    },
  );
}

export async function roomDetail(
  tx: Transaction,
  userId: string,
  id: string,
  scope: RoomScope = 'social',
) {
  const context = await roomContext(tx, userId, id, false, scope);
  const view = await card(tx, context);
  const members = view.joined
    ? await tx.socialRoomMember.findMany({
        where: { roomId: id, ...activeRoomMember },
        include: { role: true, speakingRequest: true, user: { select: accountFields } },
        orderBy: { joinedAt: 'asc' },
      })
    : [];
  const visible = [];
  const requests = [];
  for (const member of members) {
    if (
      !member.role ||
      !eligibleRoomAdult(member.user) ||
      (scope === 'dating' && !(await eligibleSpeedDating(tx, member.userId))) ||
      (await mediaBlocked(tx, userId, [member.userId]))
    )
      continue;
    const person = {
      id: member.userId,
      displayName: member.user.profile!.displayName,
      role: member.role.access,
    };
    visible.push(person);
    if (member.speakingRequest && isRoomStaff(view.role ?? undefined)) requests.push(person);
  }
  return { ...view, members: visible, requests };
}

export async function createRoom(
  tx: Transaction,
  ownerId: string,
  input: SocialRoomCreate,
  scope: RoomScope = 'social',
) {
  if (scope === 'dating') await lockSpeedDatingMembership(tx);
  const owner = await roomActor(tx, ownerId);
  const dating = input.kind === 'SPEED_DATING';
  if (
    !owner ||
    !eligibleRoomAdult(owner) ||
    dating !== (scope === 'dating') ||
    (dating && !(await eligibleSpeedDating(tx, ownerId)))
  )
    throw Error('DENIED');
  const key = { createdById: ownerId, clientId: input.clientId };
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`social-room:${ownerId}:${input.clientId}`}, 0))`;
  const existing = await tx.socialRoom.findUnique({
    where: { createdById_clientId: key },
    select: { id: true, kind: true },
  });
  if (existing) {
    if ((existing.kind === 'SPEED_DATING') !== dating) throw Error('IDEMPOTENCY_CONFLICT');
    return { id: existing.id };
  }
  const { startsAt, ...fields } = input;
  if (startsAt && Date.parse(startsAt) <= Date.now()) throw Error('INVALID_INPUT');
  if (input.communityId && !(await authorizedCommunity(tx, input.communityId, ownerId)))
    throw Error('DENIED');
  return tx.socialRoom.create({
    data: {
      ...fields,
      ...(dating && { chatEnabled: false }),
      ...key,
      ownerId,
      members: { create: { userId: ownerId, role: { create: { access: 'HOST' } } } },
      schedule: startsAt ? { create: { startsAt } } : undefined,
      events: { create: { actorId: ownerId, kind: 'CREATED' } },
    },
    select: { id: true },
  });
}

export async function registerRoom(tx: Transaction, userId: string, id: string) {
  const { room } = await roomContext(tx, userId, id, true);
  if (room.endedAt || !room.schedule) throw Error('NOT_FOUND');
  const registeredAt = new Date();
  await tx.socialRoomMember.upsert({
    where: { roomId_userId: { roomId: id, userId } },
    create: { roomId: id, userId, registeredAt },
    update: { registeredAt },
  });
}

export async function inviteToRoom(tx: Transaction, userId: string, id: string, targetId: string) {
  const { room, actor } = await roomContext(tx, userId, id, true);
  if (room.endedAt || room.ownerId !== actor.id) throw Error('DENIED');
  const where = { roomId_userId: { roomId: id, userId: targetId } };
  const [target, ban, blocked] = await Promise.all([
    roomActor(tx, targetId),
    tx.socialRoomBan.findUnique({ where }),
    mediaBlocked(tx, userId, [targetId]),
  ]);
  if (
    !target ||
    ban ||
    !eligibleRoomAdult(target) ||
    !allows(actor, 'invites', { ownerId: targetId, blocked })
  )
    throw Error('NOT_FOUND');
  if (!(await acceptsInteraction(tx, userId, targetId, 'roomInvitations'))) throw Error('NOT_FOUND');
  const invitedAt = new Date();
  await tx.socialRoomMember.upsert({
    where,
    create: { roomId: id, userId: targetId, invitedAt },
    update: { invitedAt },
  });
}

export async function joinRoom(
  tx: Transaction,
  media: LiveKit,
  userId: string,
  id: string,
  scope: RoomScope = 'social',
) {
  if (scope === 'dating') {
    await lockSpeedDatingMembership(tx);
    await lockDatingAccount(tx, userId);
  }
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR SHARE`;
  const context = await roomContext(tx, userId, id, true, scope);
  const { room, member } = context;
  const now = new Date();
  const alreadyJoined = !!member?.joinedAt && !member.leftAt;
  if (room.endedAt || (room.locked && !alreadyJoined && room.ownerId !== userId))
    throw Error('NOT_FOUND');
  if (await removalPending(tx, id, userId)) throw Error('CONFLICT');
  if (
    room.schedule &&
    (room.schedule.startsAt > now || (room.ownerId !== userId && !member?.registeredAt))
  )
    throw Error('DENIED');
  const active = await tx.socialRoomMember.findMany({
    where: { roomId: id, ...activeRoomMember },
    select: { userId: true },
  });
  if (
    await mediaBlocked(
      tx,
      userId,
      active.map((peer) => peer.userId),
    )
  )
    throw Error('NOT_FOUND');
  const role = member?.role?.access ?? 'LISTENER';
  if (!alreadyJoined) {
    const count = await roomCounts(tx, id);
    const full =
      role === 'LISTENER' ? count.listeners >= maxRoomListeners : count.speakers >= maxRoomSpeakers;
    if (full) throw Error('CONFLICT');
    await tx.socialRoomMember.upsert({
      where: { roomId_userId: { roomId: id, userId } },
      create: { roomId: id, userId, joinedAt: now, role: { create: { access: role } } },
      update: {
        joinedAt: now,
        leftAt: null,
        role: { upsert: { create: { access: role }, update: {} } },
      },
    });
    await tx.socialRoomEvent.create({ data: { roomId: id, actorId: userId, kind: 'JOINED' } });
  }
  const mediaRoom = roomMediaName(id);
  await media.prepare(mediaRoom, maxRoomListeners + maxRoomSpeakers);
  if (scope === 'dating') await roomContext(tx, userId, id, false, scope);
  return media.join(mediaRoom, userId, role === 'LISTENER' ? 'listen' : 'audio');
}

export async function reportRoom(
  tx: Transaction,
  userId: string,
  id: string,
  reason: string,
  scope: RoomScope = 'social',
) {
  const { member } = await roomContext(tx, userId, id, false, scope);
  if (!member?.joinedAt) throw Error('NOT_FOUND');
  await tx.socialRoomReport.createMany({
    data: [{ roomId: id, reporterId: userId, reason }],
    skipDuplicates: true,
  });
  await enqueueReport(tx, {
    source: 'room', sourceKey: id + ':' + userId, reporterId: userId,
    subjectId: id,
  });
}

export async function retireSpeedDatingAccess(tx: Transaction, userId: string, blockedId?: string) {
  if (!featureEnabled('dating')) return;
  const occupied = (id: string) => ({ userId: id, ...activeRoomMember });
  const rooms = await tx.socialRoom.findMany({
    where: {
      kind: 'SPEED_DATING',
      endedAt: null,
      ...(blockedId
        ? {
            AND: [
              { OR: [{ ownerId: userId }, { members: { some: occupied(userId) } }] },
              { OR: [{ ownerId: blockedId }, { members: { some: occupied(blockedId) } }] },
            ],
          }
        : { OR: [{ ownerId: userId }, { members: { some: occupied(userId) } }] }),
    },
    select: { id: true, ownerId: true },
    orderBy: { id: 'asc' },
  });
  for (const room of rooms) {
    await tx.$queryRaw`SELECT id FROM social_rooms WHERE id = ${room.id}::uuid FOR UPDATE`;
    const now = new Date();
    const media = roomMediaName(room.id);
    if (!blockedId && room.ownerId === userId) {
      await tx.socialRoom.updateMany({
        where: { id: room.id, endedAt: null },
        data: { endedAt: now },
      });
      await tx.socialRoomMember.updateMany({
        where: { roomId: room.id, ...activeRoomMember },
        data: { leftAt: now },
      });
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: room.id } });
      await enqueueMediaControl(tx, room.id, { op: 'close', room: media });
    } else {
      const identity = blockedId && room.ownerId === userId ? blockedId : userId;
      await tx.socialRoomMember.updateMany({
        where: { roomId: room.id, ...occupied(identity) },
        data: { leftAt: now },
      });
      await tx.socialRoomSpeakingRequest.deleteMany({
        where: { roomId: room.id, userId: identity },
      });
      await enqueueMediaControl(tx, room.id, { op: 'remove', room: media, identity });
    }
  }
}

import type { Transaction } from '@lamma/database';
import type { LiveKit } from '@lamma/livekit';
import { removalPending } from '@lamma/livekit/control';
import { allows, canAccessSocialRoom } from '@lamma/permissions';
import type { SocialRoomCreate } from '@lamma/validation';
import { pair } from '../friendships/friendships.repository';
import { visiblePage, type PageQuery } from '../social-pagination';
import { eligibleRoomAdult, isRoomStaff } from './social-rooms.policy';

export const maxRoomListeners = 100;
export const maxRoomSpeakers = 12;
export const roomMediaName = (id: string) => 'room-' + id;
export const activeRoomMember = { joinedAt: { not: null }, leftAt: null } as const;

const accountFields = {
  id: true,
  state: true,
  restrictedFeatures: true,
  profile: { select: { birthDate: true, displayName: true } },
} as const;
const roomRelations = { owner: { select: accountFields }, schedule: true } as const;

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

export async function roomContext(tx: Transaction, userId: string, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT id FROM social_rooms WHERE id = ${id}::uuid FOR UPDATE`;
  const [room, actor] = await Promise.all([
    tx.socialRoom.findUnique({ where: { id }, include: roomRelations }),
    roomActor(tx, userId),
  ]);
  if (!room || !actor || !eligibleRoomAdult(room.owner)) throw Error('NOT_FOUND');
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
        dating: false,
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
) {
  const now = new Date();
  return visiblePage(
    query,
    (cursor) =>
      tx.socialRoom.findMany({
        where: {
          id: cursor ? { lt: cursor } : undefined,
          ...(list === 'history'
            ? { members: { some: { userId, joinedAt: { not: null } } } }
            : { endedAt: null }),
          ...(list === 'scheduled' ? { schedule: { startsAt: { gt: now } } } : {}),
          ...(list === 'live'
            ? {
                OR: [{ schedule: null }, { schedule: { startsAt: { lte: now } } }],
                members: { some: activeRoomMember },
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
        return await card(tx, await roomContext(tx, userId, id));
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'NOT_FOUND') throw error;
        return undefined;
      }
    },
  );
}

export async function roomDetail(tx: Transaction, userId: string, id: string) {
  const context = await roomContext(tx, userId, id);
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

export async function createRoom(tx: Transaction, ownerId: string, input: SocialRoomCreate) {
  const owner = await roomActor(tx, ownerId);
  if (!owner || !eligibleRoomAdult(owner) || input.kind === 'SPEED_DATING') throw Error('DENIED');
  const key = { createdById: ownerId, clientId: input.clientId };
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`social-room:${ownerId}:${input.clientId}`}, 0))`;
  const existing = await tx.socialRoom.findUnique({
    where: { createdById_clientId: key },
    select: { id: true },
  });
  if (existing) return existing;
  const { startsAt, ...fields } = input;
  if (startsAt && Date.parse(startsAt) <= Date.now()) throw Error('INVALID_INPUT');
  if (input.communityId && !(await authorizedCommunity(tx, input.communityId, ownerId)))
    throw Error('DENIED');
  return tx.socialRoom.create({
    data: {
      ...fields,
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
  const invitedAt = new Date();
  await tx.socialRoomMember.upsert({
    where,
    create: { roomId: id, userId: targetId, invitedAt },
    update: { invitedAt },
  });
}

export async function joinRoom(tx: Transaction, media: LiveKit, userId: string, id: string) {
  const context = await roomContext(tx, userId, id, true);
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
  return media.join(mediaRoom, userId, role === 'LISTENER' ? 'listen' : 'audio');
}

export async function reportRoom(tx: Transaction, userId: string, id: string, reason: string) {
  const { member } = await roomContext(tx, userId, id);
  if (!member?.joinedAt) throw Error('NOT_FOUND');
  await tx.socialRoomReport.createMany({
    data: [{ roomId: id, reporterId: userId, reason }],
    skipDuplicates: true,
  });
}

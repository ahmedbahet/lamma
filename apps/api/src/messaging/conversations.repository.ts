import type { Transaction } from '@lamma/database';
import { allows, canManageConversation, mayUseFeature, type Subject } from '@lamma/permissions';
import type {
  ChatListQuery,
  CreateGroupChat,
  GroupChatIntent,
  OpenDirectChat,
} from '@lamma/validation';
import { pair } from '../friendships/friendships.repository';
import { acceptsInteraction } from '../settings/interaction-settings.repository';
import { chatChanged } from './events';
import { commitMessage } from './messaging.repository';
import { activeActor, blockers, context, lockPairs, type ChatContext } from './messaging.policy';

const profile = {
  select: { id: true, profile: { select: { username: true, displayName: true } } },
} as const;
type Person = {
  id: string;
  profile: { displayName: string; username: string } | null;
};
const person = (user: Person) => ({
  id: user.id,
  name: user.profile?.displayName ?? '',
  username: user.profile?.username ?? '',
});
const peerInclude = {
  low: profile,
  high: profile,
  request: true,
  avatar: { select: { id: true, state: true, ownerId: true } },
} as const;

async function friendlyPeers(tx: Transaction, userId: string, candidates?: string[]) {
  const rows = await tx.friendship.findMany({
    where: {
      OR: [
        { lowId: userId, highId: candidates ? { in: candidates } : undefined },
        { highId: userId, lowId: candidates ? { in: candidates } : undefined },
      ],
    },
  });
  return rows.map(({ lowId, highId }) => (lowId === userId ? highId : lowId));
}

async function requireInvitable(tx: Transaction, actor: Subject, ids: string[]) {
  await lockPairs(tx, actor.id, ids);
  const [friends, blocked, users] = await Promise.all([
    friendlyPeers(tx, actor.id, ids),
    blockers(tx, actor.id),
    tx.user.findMany({ where: { id: { in: ids } } }),
  ]);
  if (
    ids.length !== friends.length ||
    users.length !== ids.length ||
    users.some(
      (user) =>
        !mayUseFeature(user, 'messages') ||
        !allows(actor, 'invites', { ownerId: user.id, blocked: blocked.has(user.id) }),
    )
  ) {
    throw Error('NOT_FOUND');
  }
}

export async function openDirect(
  tx: Transaction,
  userId: string,
  { userId: otherId, initial }: OpenDirectChat,
) {
  const ids = pair(userId, otherId);
  if (initial) {
    const key = 'chat-requests:' + userId;
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }
  await lockPairs(tx, userId, [otherId]);
  const [actor, peer, blocked] = await Promise.all([
    activeActor(tx, userId),
    tx.user.findUnique({
      where: { id: otherId },
      include: { profile: { include: { privacy: true } } },
    }),
    blockers(tx, userId),
  ]);
  if (
    !peer?.profile ||
    !mayUseFeature(peer, 'messages') ||
    !allows(actor, 'messages', { ownerId: otherId, blocked: blocked.has(otherId) })
  )
    throw Error('NOT_FOUND');
  const existing = await tx.conversation.findUnique({ where: { lowId_highId: ids } });
  if (existing) {
    const access = await context(tx, userId, existing.id, !!initial);
    if (initial) await commitMessage(tx, userId, initial, access);
    return { id: existing.id };
  }
  const friend = await tx.friendship.findUnique({ where: { lowId_highId: ids } });
  if (!friend) {
    if ((peer.profile.privacy?.audience ?? 'PUBLIC') !== 'PUBLIC') throw Error('NOT_FOUND');
    if (!(await acceptsInteraction(tx, userId, otherId, 'messageRequests'))) throw Error('NOT_FOUND');
    if (!initial) throw Error('DENIED');
    const sent = await tx.messageRequest.count({
      where: { senderId: userId, createdAt: { gt: new Date(Date.now() - 86400000) } },
    });
    if (sent >= 10) throw Error('RATE_LIMITED');
  }
  const conversation = await tx.conversation.create({
    data: {
      kind: 'DIRECT',
      creatorId: userId,
      ...ids,
      members: { create: [{ userId }, { userId: otherId }] },
    },
  });
  if (!friend) {
    await tx.messageRequest.create({
      data: { conversationId: conversation.id, senderId: userId, recipientId: otherId },
    });
  }
  if (initial) {
    const access = await context(tx, userId, conversation.id, true);
    await commitMessage(tx, userId, initial, access);
  } else {
    await chatChanged(tx, conversation.id, userId, blocked);
  }
  return { id: conversation.id };
}

export function datingConversation(tx: Transaction, datingMatchId: string) {
  return tx.conversation.findUnique({ where: { datingMatchId }, select: { id: true } });
}

export function createDatingConversation(
  tx: Transaction,
  match: { id: string; lowId: string; highId: string },
) {
  return tx.conversation.create({
    data: {
      kind: 'DATING',
      creatorId: match.lowId,
      datingMatchId: match.id,
      members: { create: [{ userId: match.lowId }, { userId: match.highId }] },
    },
    select: { id: true },
  });
}

export async function createGroup(tx: Transaction, userId: string, input: CreateGroupChat) {
  const actor = await activeActor(tx, userId);
  const key = `chat-group:${userId}:${input.clientId}`;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  const previous = await tx.conversation.findUnique({
    where: { creatorId_creationKey: { creatorId: userId, creationKey: input.clientId } },
    select: { id: true },
  });
  if (previous) return previous;
  await requireInvitable(tx, actor, input.memberIds);
  const conversation = await tx.conversation.create({
    data: {
      kind: 'GROUP',
      creatorId: userId,
      name: input.name,
      creationKey: input.clientId,
      members: {
        create: [
          { userId, role: { create: { access: 'OWNER' } } },
          ...input.memberIds.map((id) => ({
            userId: id,
            role: { create: { access: 'MEMBER' as const } },
          })),
        ],
      },
    },
  });
  await chatChanged(tx, conversation.id, userId, new Set());
  return { id: conversation.id };
}

export async function manageGroup(
  tx: Transaction,
  userId: string,
  id: string,
  input: GroupChatIntent,
) {
  const { member, conversation, blocked } = await context(tx, userId, id, true);
  if (conversation.kind !== 'GROUP') throw Error('NOT_FOUND');
  if (input.action !== 'leave' && !canManageConversation(member.user, member))
    throw Error('DENIED');
  const owner = member.role?.access === 'OWNER';
  if (input.action === 'rename') {
    await tx.conversation.update({ where: { id }, data: { name: input.name } });
  } else if (input.action === 'avatar') {
    if (
      input.assetId &&
      !(await tx.mediaAsset.findFirst({
        where: {
          id: input.assetId,
          ownerId: userId,
          state: 'READY',
          photo: null,
          chatOnly: false,
          storyOnly: false,
        },
        select: { id: true },
      }))
    )
      throw Error('NOT_FOUND');
    await tx.conversation.update({ where: { id }, data: { avatarId: input.assetId } });
  } else {
    const target = input.action === 'leave' ? userId : input.userId;
    const identity = { conversationId: id, userId: target };
    const where = { conversationId_userId: identity };
    const current = await tx.conversationMember.findUnique({ where, include: { role: true } });
    if (input.action === 'add') {
      if (current && current.removedAt === null) return { ok: true as const };
      await requireInvitable(tx, member.user, [target]);
      if (
        (await tx.conversationMember.count({ where: { conversationId: id, removedAt: null } })) >=
        100
      )
        throw Error('CONFLICT');
      await tx.conversationMember.upsert({
        where,
        create: { ...identity, joinedSequence: conversation.nextSequence },
        update: { joinedSequence: conversation.nextSequence, removedAt: null },
      });
      await tx.conversationRole.upsert({
        where,
        create: { ...identity, access: 'MEMBER' },
        update: { access: 'MEMBER' },
      });
      await tx.conversationRead.deleteMany({ where: identity });
    } else {
      if (!current || current.removedAt !== null) throw Error('NOT_FOUND');
      if (
        current.role?.access === 'OWNER' ||
        (!owner &&
          (input.action === 'role' ||
            (input.action !== 'leave' && current.role?.access === 'ADMIN')))
      )
        throw Error('DENIED');
      if (input.action === 'role') {
        await tx.conversationRole.update({ where, data: { access: input.role } });
      } else {
        await tx.conversationMember.update({ where, data: { removedAt: new Date() } });
        await tx.conversationRole.deleteMany({ where: identity });
      }
    }
  }
  await chatChanged(tx, id, userId, blocked);
  return { ok: true as const };
}

type SummaryMember = Pick<ChatContext['member'], 'userId' | 'role' | 'preference'>;
type SummaryConversation = Pick<ChatContext['conversation'], 'id' | 'kind' | 'name' | 'request'> & {
  low: Person | null;
  high: Person | null;
  avatar: { id: string; ownerId: string; state: string } | null;
};

function summarize(member: SummaryMember, chat: SummaryConversation, blocked: ReadonlySet<string>) {
  const peer = chat.low?.id === member.userId ? chat.high : chat.low;
  const pref = member.preference;
  return {
    id: chat.id,
    viewerId: member.userId,
    kind: chat.kind,
    title: chat.name ?? peer?.profile?.displayName ?? '',
    avatarId:
      chat.avatar?.state === 'READY' && !blocked.has(chat.avatar.ownerId) ? chat.avatar.id : null,
    peer: peer ? person(peer) : null,
    role: member.role?.access ?? null,
    request:
      chat.request?.status === 'PENDING'
        ? { incoming: chat.request.recipientId === member.userId }
        : null,
    archived: pref?.archived ?? false,
    muted: !!(pref?.muted || (pref?.mutedUntil && pref.mutedUntil > new Date())),
    shareReads: pref?.shareReads ?? false,
  };
}

export async function getChat(tx: Transaction, userId: string, id: string) {
  const { member, blocked } = await context(tx, userId, id, true);
  const chat = await tx.conversation.findUniqueOrThrow({
    where: { id },
    include: {
      ...peerInclude,
      members: {
        where: { removedAt: null, userId: { notIn: [...blocked] } },
        include: { user: profile, role: true },
        orderBy: { userId: 'asc' },
      },
    },
  });
  return {
    ...summarize(member, chat, blocked),
    members: chat.members.map(({ user, role }) => ({
      ...person(user),
      role: role?.access ?? ('MEMBER' as const),
    })),
    history: 'current-members-since-join' as const,
  };
}

export async function listChats(
  tx: Transaction,
  userId: string,
  { cursor, limit, tab, archived }: ChatListQuery,
) {
  const actor = await activeActor(tx, userId);
  const blocked = [...(await blockers(tx, userId))];
  const friends = tab === 'friends' ? await friendlyPeers(tx, userId) : [];
  const eligible = {
    id: { notIn: blocked },
    OR: [
      { state: 'ACTIVE' as const },
      {
        state: 'RESTRICTED' as const,
        NOT: { restrictedFeatures: { has: 'messages' } },
      },
    ],
  };
  const direct = {
    kind: 'DIRECT' as const,
    low: { is: eligible },
    high: { is: eligible },
    AND: [
      tab === 'requests'
        ? { request: { is: { status: 'PENDING' as const } } }
        : { OR: [{ request: { is: null } }, { request: { is: { status: 'ACCEPTED' as const } } }] },
      ...(tab === 'friends'
        ? [{ OR: [{ lowId: { in: friends } }, { highId: { in: friends } }] }]
        : []),
    ],
  };
  const groups = { kind: 'GROUP' as const };
  const rows = await tx.conversationMember.findMany({
    where: {
      userId: actor.id,
      removedAt: null,
      conversationId: cursor ? { lt: cursor } : undefined,
      ...(archived === 'true'
        ? { preference: { is: { archived: true } } }
        : { OR: [{ preference: { is: null } }, { preference: { is: { archived: false } } }] }),
      conversation: tab === 'groups' ? groups : tab === 'all' ? { OR: [groups, direct] } : direct,
    },
    orderBy: { conversationId: 'desc' },
    take: limit + 1,
    include: { role: true, preference: true, conversation: { include: peerInclude } },
  });
  const excluded = new Set(blocked);
  const items = rows.slice(0, limit).map((row) => summarize(row, row.conversation, excluded));
  return { items, nextCursor: rows.length > limit ? items.at(-1)!.id : null };
}

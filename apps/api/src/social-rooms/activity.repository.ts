import type { database, Transaction } from '@lamma/database';
import { roomReaction, type RoomActivityIntent } from '@lamma/event-contracts';
import { hkdfSync } from 'node:crypto';
import { digest } from '../auth/challenge.service';
import { RiskRepository } from '../auth/risk.repository';
import { chatInviteForRoom, enterFromChat } from '../games/games.repository';
import { decryptText, encryptText, messageKey } from '../messaging/cipher';
import { visiblePage, type PageQuery } from '../social-pagination';
import {
  activeMember,
  activeRoomMember,
  mediaBlocked,
  roomActor,
  roomContext,
} from './social-rooms.repository';
import { eligibleRoomAdult, isRoomStaff } from './social-rooms.policy';

const interactiveKinds = ['TEXT', 'REACTION', 'GAME_INVITE'];
const roomKey = () =>
  Buffer.from(hkdfSync('sha256', messageKey(), 'lamma', 'social-room-text-v1', 32));

export async function postRoomActivity(
  db: ReturnType<typeof database>,
  actorId: string,
  sessionId: string,
  input: RoomActivityIntent,
) {
  const session = await db.session.findFirst({
    where: { id: sessionId, userId: actorId, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  if (!session) throw Error('DENIED');
  await new RiskRepository(db).reserve(session, {
    action: 'social_room_activity',
    subjectHash: digest(actorId),
    limit: 45,
    deviceLimit: 90,
    windowMs: 60000,
  });
  return db.$transaction(async (tx) => {
    const { roomId, clientId, content } = input;
    const context = await roomContext(tx, actorId, roomId, true);
    const role = activeMember(context);
    if (!context.room.chatEnabled) throw Error('DENIED');
    const key = { roomId, actorId, clientId };
    const previous = await tx.socialRoomEvent.findUnique({
      where: { roomId_actorId_clientId: key },
      select: { id: true, createdAt: true },
    });
    if (previous) return { event: previous, recipients: [] };
    const recipients = await tx.socialRoomMember.findMany({
      where: {
        roomId,
        ...activeRoomMember,
        user: {
          outgoingBlocks: { none: { targetId: { in: [actorId, context.room.ownerId] } } },
          incomingBlocks: { none: { ownerId: { in: [actorId, context.room.ownerId] } } },
        },
      },
      select: { userId: true },
    });
    const recipientIds = recipients.map((row) => row.userId);
    let targetId: string | undefined;
    if (content.kind === 'GAME_INVITE') {
      if (!isRoomStaff(role)) throw Error('DENIED');
      const openGame = await tx.socialRoomEvent.findFirst({
        where: { roomId, actorId, kind: 'GAME_OPENED', targetId: content.gameRoomId },
        select: { id: true },
      });
      if (!openGame) throw Error('NOT_FOUND');
      targetId = (
        await chatInviteForRoom(
          tx,
          actorId,
          content.gameRoomId,
          recipientIds.filter((id) => id !== actorId),
        )
      ).id;
    }
    const event = await tx.socialRoomEvent.create({
      data: {
        ...key,
        kind: content.kind,
        targetId,
        encryptedText:
          content.kind === 'TEXT'
            ? encryptText(
                roomKey(),
                { conversationId: roomId, senderId: actorId, clientId },
                content.text,
              )
            : undefined,
        reaction: content.kind === 'REACTION' ? content.reaction : undefined,
      },
      select: { id: true, createdAt: true },
    });
    return { event, recipients: recipientIds };
  });
}

export async function readRoomActivity(
  tx: Transaction,
  actorId: string,
  roomId: string,
  query: PageQuery,
) {
  const context = await roomContext(tx, actorId, roomId);
  activeMember(context);
  return visiblePage(
    query,
    (cursor) =>
      tx.socialRoomEvent.findMany({
        where: {
          roomId,
          kind: { in: interactiveKinds },
          createdAt: { gte: context.member?.joinedAt ?? new Date() },
          id: cursor ? { lt: cursor } : undefined,
        },
        orderBy: { id: 'desc' },
        take: 50,
      }),
    (row) => row.id,
    async (row) => {
      const user = await roomActor(tx, row.actorId);
      if (!user || !eligibleRoomAdult(user) || (await mediaBlocked(tx, actorId, [row.actorId])))
        return undefined;
      const card = {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        author: { id: user.id, displayName: user.profile!.displayName },
      };
      if (row.kind === 'TEXT' && row.encryptedText && row.clientId) {
        const text = decryptText(
          roomKey(),
          { conversationId: roomId, senderId: row.actorId, clientId: row.clientId },
          row.encryptedText,
        );
        return { ...card, kind: 'TEXT' as const, text };
      }
      if (row.kind === 'REACTION')
        return { ...card, kind: 'REACTION' as const, reaction: roomReaction.parse(row.reaction) };
      if (row.kind === 'GAME_INVITE') return { ...card, kind: 'GAME_INVITE' as const };
      return undefined;
    },
  );
}

export async function joinRoomGame(
  tx: Transaction,
  actorId: string,
  roomId: string,
  activityId: string,
) {
  const context = await roomContext(tx, actorId, roomId, true);
  activeMember(context);
  const invite = await tx.socialRoomEvent.findFirst({
    where: {
      id: activityId,
      roomId,
      kind: 'GAME_INVITE',
      createdAt: { gte: context.member?.joinedAt ?? new Date() },
    },
  });
  if (!invite?.targetId || (await mediaBlocked(tx, actorId, [invite.actorId])))
    throw Error('NOT_FOUND');
  return enterFromChat(tx, actorId, invite.targetId);
}

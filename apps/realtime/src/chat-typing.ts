import { randomUUIDv7 } from 'node:crypto';
import { chatTyping, chatTypingIntent, events } from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import { canAccessConversation } from '@lamma/permissions';
import type { Server } from 'socket.io';
import type { Redis } from 'ioredis';

export function chatTypingListeners(io: Server, db: ReturnType<typeof database>, redis: Redis) {
  io.on('connection', (socket) => {
    const userId: string | undefined = socket.data.userId;
    const sessionId: string = socket.data.sessionId;
    if (!userId) return;
    socket.on(events.chatTyping, (raw: unknown) => {
      const result = chatTypingIntent.safeParse(raw);
      if (result.success)
        void publish(userId, sessionId, result.data.conversationId).catch(() => {});
    });
  });
  async function publish(userId: string, sessionId: string, conversationId: string) {
    if (!(await redis.set('chat:typing:v1:' + userId, '1', 'PX', 1700, 'NX'))) return;
    const [session, member] = await Promise.all([
      db.session.findFirst({
        where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      }),
      db.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
        include: { user: true, conversation: { include: { request: true } } },
      }),
    ]);
    if (
      !session ||
      !member ||
      member.conversation.kind === 'DATING' ||
      !canAccessConversation(member.user, member) ||
      (member.conversation.request && member.conversation.request.status !== 'ACCEPTED')
    )
      return;
    const recipients = await db.conversationMember.findMany({
      where: {
        conversationId,
        removedAt: null,
        userId: { not: userId },
        user: {
          outgoingBlocks: { none: { targetId: userId } },
          incomingBlocks: { none: { ownerId: userId } },
        },
      },
      include: { user: true },
    });
    const rooms = recipients
      .filter((peer) => canAccessConversation(peer.user, peer))
      .map((peer) => 'user:' + peer.userId);
    if (!rooms.length) return;
    const now = new Date();
    const event = chatTyping.parse({
      eventId: randomUUIDv7(),
      eventType: events.chatTyping,
      schemaVersion: 1,
      aggregateId: conversationId,
      correlationId: randomUUIDv7(),
      occurredAt: now.toISOString(),
      payload: { userId, expiresAt: new Date(+now + 4500).toISOString() },
    });
    io.to(rooms).emit(event.eventType, event);
  }
}

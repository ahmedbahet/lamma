import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '@lamma/database';
import { chatChangeSource, events, notificationRequest } from '@lamma/event-contracts';
import { canAccessConversation } from '@lamma/permissions';

export async function chatChanged(
  tx: Transaction,
  conversationId: string,
  actorId: string,
  blocked: ReadonlySet<string>,
  send?: { id: string; sequence: number },
  privateTo?: string,
) {
  const members = await tx.conversationMember.findMany({
    where: { conversationId, removedAt: null, userId: privateTo },
    include: { user: true, preference: true },
  });
  const now = new Date();
  const source = chatChangeSource.parse({ conversationId, actorId, sequence: send?.sequence });
  const records = members
    .filter((member) => canAccessConversation(member.user, member, blocked.has(member.userId)))
    .flatMap((member) => {
      const base = {
        aggregateId: member.userId,
        correlationId: send?.id ?? conversationId,
        occurredAt: now,
        schemaVersion: 1,
      };
      const change = { ...base, eventType: events.chatChanged, payload: source };
      if (
        !send ||
        member.userId === actorId ||
        member.preference?.muted ||
        (member.preference?.mutedUntil && member.preference.mutedUntil > now)
      )
        return [change];
      const notice = notificationRequest.shape.payload.parse({
        category: 'messaging',
        actorId,
        conversationId,
        expiresAt: new Date(+now + 86400000).toISOString(),
      });
      return [change, { ...base, eventType: events.notificationRequested, payload: notice }];
    });
  if (records.length)
    await tx.outboxEvent.createMany({
      data: records.map((row) => ({
        id: randomUUIDv7(),
        ...row,
      })),
    });
}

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
  // Read only the recipient policy inputs, in the same transaction as the outbox write.
  const members = await tx.$queryRaw<{
    userId: string; removedAt: Date | null; id: string; state: string;
    restrictedFeatures: string[]; muted: boolean | null; mutedUntil: Date | null;
  }[]>`
    SELECT m.user_id AS "userId", m.removed_at AS "removedAt", u.id, u.state::text AS state,
      u.restricted_features AS "restrictedFeatures", p.muted, p.muted_until AS "mutedUntil"
    FROM conversation_members m JOIN users u ON u.id = m.user_id
    LEFT JOIN conversation_preferences p
      ON p.conversation_id = m.conversation_id AND p.user_id = m.user_id
    WHERE m.conversation_id = ${conversationId}::uuid AND m.removed_at IS NULL
      AND (${privateTo ?? null}::uuid IS NULL OR m.user_id = ${privateTo ?? null}::uuid)`;
  const now = new Date();
  const source = chatChangeSource.parse({ conversationId, actorId, sequence: send?.sequence });
  const records = members
    .filter((member) => canAccessConversation(member, member, blocked.has(member.userId)))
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
        member.muted ||
        (member.mutedUntil && member.mutedUntil > now)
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

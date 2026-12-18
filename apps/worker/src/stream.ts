import { materialize } from './notifications';
import { featureEnabled } from '@lamma/config';
import { Redis } from 'ioredis';
import {
  chatChangeSource,
  datingMatchNoticeSource,
  durableEvent,
  events,
  streamChannel,
  type DurableEvent,
} from '@lamma/event-contracts';
import { currentChatRecipient } from './chat-delivery';
import type { database } from '@lamma/database';
import { log } from '@lamma/observability';

type DB = ReturnType<typeof database>;
export async function publishStream(
  db: DB,
  send: (e: DurableEvent) => Promise<unknown>,
  recipient?: string,
) {
  const rows = await db.outboxEvent.findMany({
    where: {
      publishedAt: null,
      eventType: {
        in: [
          events.registered,
          events.newLogin,
          events.notificationCreated,
          events.notificationRequested,
          events.datingMatchNoticeRequested,
          events.chatChanged,
          events.callChanged,
          events.walletUpdated,
          events.objectiveClaimed,
          events.inventoryChanged,
        ],
      },
      aggregateId: recipient,
    },
    orderBy: { id: 'asc' },
    take: 50,
  });
  for (const row of rows) {
    const event = await db.$transaction(async (tx) => {
      const userId = row.aggregateId;
      const recipient = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE
      `;
      if (!recipient.length) {
        // Account deletion can leave queued updates behind. Retire them without blocking the batch.
        await tx.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        return null;
      }
      if (row.eventType === events.registered) {
        const claim = await tx.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (!claim.count) return null;
        const payload = row.payload;
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('sessionId' in payload) ||
          typeof payload.sessionId !== 'string'
        )
          throw Error('INVALID_INPUT');
        const guestId = payload.sessionId;
        const updated = await tx.gameGuest.updateMany({
          where: { id: guestId, userId: null },
          data: { userId },
        });
        if (updated.count)
          await tx.gameRoomMember.updateMany({
            where: { guestId, userId: null },
            data: { userId, guestId: null },
          });
        return null;
      }
      if (row.eventType === events.notificationRequested) {
        const claim = await tx.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (claim.count) await materialize(tx, row);
        return null;
      }
      if (row.eventType === events.datingMatchNoticeRequested) {
        const claim = await tx.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (!claim.count || !featureEnabled('dating')) return null;
        const { matchId } = datingMatchNoticeSource.parse(row.payload);
        const match = await tx.datingMatch.findFirst({
          where: {
            id: matchId,
            closedAt: null,
            OR: [{ lowId: userId }, { highId: userId }],
          },
          select: { id: true },
        });
        if (match)
          await tx.datingMatchNotice.createMany({
            data: [{ matchId, userId }],
            skipDuplicates: true,
          });
        return null;
      }
      const chat = row.eventType === events.chatChanged;
      if (chat) {
        const { conversationId, actorId, sequence } = chatChangeSource.parse(row.payload);
        if (!(await currentChatRecipient(tx, userId, conversationId, actorId, sequence))) {
          await tx.outboxEvent.updateMany({
            where: { id: row.id, publishedAt: null },
            data: { publishedAt: new Date() },
          });
          return null;
        }
      }
      const saved = await tx.userEvent.findUnique({ where: { eventId: row.id } });
      if (saved) return durableEvent.parse(saved.envelope);
      if (row.eventType === events.newLogin) await materialize(tx, row);
      const last = await tx.userEvent.findFirst({
        where: { userId },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });
      const sequence = (last?.sequence ?? 0) + 1;
      const envelope = durableEvent.parse({
        eventId: row.id,
        aggregateId: userId,
        correlationId: row.correlationId,
        schemaVersion: row.schemaVersion,
        occurredAt: row.occurredAt.toISOString(),
        payload: chat ? {} : row.payload,
        eventType: row.eventType,
        sequence,
      });
      await tx.userEvent.create({ data: { userId, eventId: row.id, sequence, envelope } });
      return envelope;
    });
    if (!event) continue;
    await send(event);
    await db.outboxEvent.updateMany({
      where: { id: row.id, publishedAt: null },
      data: { publishedAt: new Date(), sequence: event.sequence },
    });
  }
}
export function startStream(db: DB, url: string, recipient?: string) {
  const pub = new Redis(url, { maxRetriesPerRequest: 1 });
  let running: Promise<void> | undefined;
  function poll() {
    return (running ??= publishStream(
      db,
      (e) => pub.publish(streamChannel, JSON.stringify(e)),
      recipient,
    ).finally(() => {
      running = undefined;
    }));
  }
  const tick = () => void poll().catch(() => log('publish_failed'));
  const timer = setInterval(tick, 500);
  tick();
  return {
    poll,
    async close() {
      clearInterval(timer);
      await running?.catch(() => {});
      pub.disconnect();
    },
  };
}

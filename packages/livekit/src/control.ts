import type { database, Transaction } from '@lamma/database';
import { events, mediaControl, type MediaControl } from '@lamma/event-contracts';
import { randomUUIDv7 } from 'node:crypto';
import type { LiveKit } from './index';

type DB = ReturnType<typeof database>;

export async function enqueueMediaControl(
  tx: Transaction,
  aggregateId: string,
  command: MediaControl,
) {
  const row = await tx.outboxEvent.create({
    data: {
      aggregateId,
      eventType: events.mediaControlRequested,
      schemaVersion: 1,
      correlationId: randomUUIDv7(),
      payload: mediaControl.parse(command),
    },
    select: { id: true },
  });
  return row.id;
}

export async function removalPending(tx: Transaction, aggregateId: string, identity: string) {
  return !!(await tx.outboxEvent.findFirst({
    where: {
      aggregateId,
      eventType: events.mediaControlRequested,
      publishedAt: null,
      AND: [
        { payload: { path: ['op'], equals: 'remove' } },
        { payload: { path: ['identity'], equals: identity } },
      ],
    },
    select: { id: true },
  }));
}

export async function deliverMediaControl(db: DB, media: LiveKit, id: string) {
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM outbox_events WHERE id = ${id}::uuid FOR UPDATE`;
      const row = await tx.outboxEvent.findFirst({
        where: { id, eventType: events.mediaControlRequested, publishedAt: null },
      });
      if (!row) return;
      const command = mediaControl.parse(row.payload);
      if (command.room.startsWith('room-')) {
        await tx.$queryRaw`SELECT id FROM social_rooms WHERE id = ${row.aggregateId}::uuid FOR UPDATE`;
      }
      if (command.op === 'close') {
        await media.close(command.room);
      } else if (command.op === 'remove') {
        await media.remove(command.room, command.identity);
        if (command.room.startsWith('room-')) {
          await tx.socialRoomBan.updateMany({
            where: { roomId: row.aggregateId, userId: command.identity, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      } else if (command.op === 'mute') {
        await media.muteMicrophone(command.room, command.identity);
      } else {
        const member = await tx.socialRoomMember.findFirst({
          where: {
            roomId: row.aggregateId,
            userId: command.identity,
            joinedAt: { not: null },
            leftAt: null,
            room: { endedAt: null, bans: { none: { userId: command.identity } } },
            role: { access: { not: 'LISTENER' } },
          },
          select: { userId: true },
        });
        if (member) await media.updatePublishing(command.room, command.identity, 'audio');
      }
      await tx.outboxEvent.update({ where: { id }, data: { publishedAt: new Date() } });
    },
    { timeout: 12000 },
  );
}

export async function publishMediaControls(db: DB, media: LiveKit) {
  const rows = await db.outboxEvent.findMany({
    where: { eventType: events.mediaControlRequested, publishedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true },
    take: 16,
  });
  return Promise.allSettled(rows.map(({ id }) => deliverMediaControl(db, media, id)));
}

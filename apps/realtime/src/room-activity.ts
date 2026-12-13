import { postRoomActivity } from '@lamma/api/social-rooms';
import {
  events,
  roomActivityAck,
  roomActivityChanged,
  roomActivitySubmit,
} from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import type { Server } from 'socket.io';

export function roomActivityListeners(io: Server, db: ReturnType<typeof database>) {
  io.on('connection', (socket) => {
    const { userId, sessionId } = socket.data as { userId?: string; sessionId: string };
    if (!userId) return;
    socket.on(events.roomActivitySubmit, (raw: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function') return;
      const parsed = roomActivitySubmit.safeParse(raw);
      if (!parsed.success) {
        acknowledge(roomActivityAck.parse({ ok: false, code: 'INVALID_INPUT' }));
        return;
      }
      void postRoomActivity(db, userId, sessionId, parsed.data)
        .then(({ event, recipients }) => {
          if (recipients.length)
            io.to(recipients.map((id) => 'user:' + id)).emit(
              events.roomActivityChanged,
              roomActivityChanged.parse({
                eventId: event.id,
                eventType: events.roomActivityChanged,
                schemaVersion: 1,
                aggregateId: parsed.data.roomId,
                occurredAt: event.createdAt.toISOString(),
                correlationId: parsed.data.clientId,
                payload: {},
              }),
            );
          acknowledge(roomActivityAck.parse({ ok: true, id: event.id }));
        })
        .catch((error: unknown) => {
          const label = error instanceof Error ? error.message : '';
          const code = ['DENIED', 'NOT_FOUND', 'RATE_LIMITED', 'INVALID_INPUT'].includes(label)
            ? label === 'NOT_FOUND'
              ? 'DENIED'
              : label
            : 'UNAVAILABLE';
          acknowledge(roomActivityAck.parse({ ok: false, code }));
        });
    });
  });
}

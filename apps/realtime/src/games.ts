import { channel } from 'node:diagnostics_channel';
import { randomUUIDv7 } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { Redis } from 'ioredis';
import type { database } from '@lamma/database';
import { roomAction } from '@lamma/api/rooms';
import { playerSnapshot, seat } from '@lamma/game-runtime/runtime';
import { gameSubmit, gameReady, gameReconnect, gameCommand, gameDelivery, gameReportStatusRequest, gameReportStatus } from '@lamma/validation';
import { gameReportStatusForSeat } from './game-report-status';
import {
  gameEvents,
  gameNotice,
  gameChannel,
  commandChannel,
  type GameNotice,
} from '@lamma/event-contracts';

export function games(io: Server, db: ReturnType<typeof database>, redis: Redis) {
  const feed = redis.duplicate(),
    ready = feed.subscribe(gameChannel);
  async function send(socket: Socket, event: GameNotice, recoveryDeadline?: number) {
    const { sessionId, userId } = socket.data;
    const id = event.aggregateId;
    const payload = await db.$transaction(async (tx) => {
      if (event.payload.scope === 'match') {
        const snapshot = await playerSnapshot(tx, id, sessionId);
        return { ...snapshot, actionId: event.payload.actionId };
      }
      if (!(await seat(tx, id, sessionId))) throw Error('DENIED');
      const room = await roomAction(tx, userId ?? sessionId, id, { op: 'view' }, !userId);
      return { scope: 'room', memberId: event.payload.memberId, room };
    });
    if (!socket.connected) return false;
    const delivery = gameDelivery.parse({ ...event, payload });
    if (recoveryDeadline === undefined) return socket.emit(event.eventType, delivery);
    // A Socket.IO ACK is scoped to this delivery. Include snapshot lookup in the five-second budget.
    return socket.timeout(Math.max(0, recoveryDeadline - Date.now())).emit(
      event.eventType, delivery, (error: unknown, ...reply: unknown[]) => {
        const accepted = !error && reply.length === 0 && Date.now() < recoveryDeadline;
        channel('lamma.business').publish(accepted ? 'reconnect_confirmed' : 'reconnect_unconfirmed');
      },
    );
  }
  async function fanout(message: string) {
    const event = gameNotice.parse(JSON.parse(message));
    const roomId =
      event.payload.scope === 'room'
        ? event.aggregateId
        : (await db.gameMatch.findUniqueOrThrow({
            where: { id: event.aggregateId }, select: { roomId: true },
          })).roomId;
    const roster = await db.gameRoomMember.findMany({
      where: { roomId, leftAt: null }, select: { userId: true, guestId: true },
    });
    const recipients = new Set(roster.map((m) => m.userId ?? m.guestId));
    const sockets = [...io.sockets.sockets.values()].filter((s) =>
      recipients.has(s.data.userId ?? s.data.sessionId),
    );
    await Promise.allSettled(sockets.map((s) => send(s, event)));
  }
  feed.on('message', (_, raw) => void fanout(raw).catch(() => {}));
  io.on('connection', (socket) => {
    const { userId, sessionId } = socket.data;
    const handle = (type: string, run: (raw: unknown, receivedAt: number) => Promise<unknown>) =>
      socket.on(type, (raw: unknown) => {
        const receivedAt = Date.now();
        void (async () => {
          const key = 'game:limit:' + (userId ?? sessionId);
          const count = await redis.incr(key);
          if (count === 1) await redis.expire(key, 1);
          if (count <= 30) await run(raw, receivedAt);
        })().catch(() => {
          /* Malformed or unauthorized requests receive no private data. */
        });
      });
    handle(gameEvents.ready, async (raw) => {
      const event = gameReady.parse(raw);
      await db.$transaction(async (tx) => {
        if (!(await seat(tx, event.aggregateId, sessionId))) throw Error('DENIED');
        await roomAction(
          tx,
          userId ?? sessionId,
          event.aggregateId,
          { op: 'ready', ready: event.payload.ready },
          !userId,
        );
      });
    });
    handle(gameEvents.submit, async (raw) => {
      const event = gameSubmit.parse(raw);
      const match = await db.gameMatch.findUniqueOrThrow({ where: { id: event.aggregateId } });
      if (!(await seat(db, match.roomId, sessionId))) return;
      await redis.publish(commandChannel, JSON.stringify(gameCommand.parse({ sessionId, event })));
    });
    handle(gameEvents.reportStatusRequest, async (raw) => {
      const request = gameReportStatusRequest.parse(raw);
      const match = await db.gameMatch.findUniqueOrThrow({ where: { id: request.aggregateId } });
      const member = await seat(db, match.roomId, sessionId);
      if (!member) return;
      const guest = member.guestId === sessionId;
      const status = await gameReportStatusForSeat(db, {
        matchId: match.id, round: request.payload.round, reportId: request.payload.reportId,
        reporterId: guest ? null : member.userId, guestSeatId: guest ? member.id : null,
      });
      socket.emit(gameEvents.reportStatus, gameReportStatus.parse({
        eventId: randomUUIDv7(), eventType: gameEvents.reportStatus, schemaVersion: 1,
        occurredAt: new Date().toISOString(), correlationId: request.eventId, aggregateId: match.id,
        payload: { reportId: request.payload.reportId, status },
      }));
    });
    handle(gameEvents.reconnect, async (raw, receivedAt) => {
      const event = gameReconnect.parse(raw);
      const deadline = event.payload.recovering ? receivedAt + 5000 : undefined;
      const sent = await send(socket, {
        ...event,
        eventId: randomUUIDv7(),
        occurredAt: new Date().toISOString(),
        correlationId: event.eventId,
        eventType: gameEvents.updated,
        payload: { scope: 'match', stateVersion: event.payload.stateVersion },
      }, deadline).catch(() => false);
      channel('lamma.business').publish(sent ? 'reconnect_sent' : 'reconnect_failed');
      if (deadline && !sent) channel('lamma.business').publish('reconnect_unconfirmed');
    });
  });
  return { ready, close: () => feed.disconnect() };
}

import { durableEvent, streamChannel } from '@lamma/event-contracts';
import { games } from './games';
import { chatTypingListeners } from './chat-typing';
import { roomActivityListeners } from './room-activity';
import { presence } from './presence';
import { createHash } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { Redis } from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';
import type { database } from '@lamma/database';
import { environment, featureEnabled } from '@lamma/config';
import { mayUseFeature, ownsResource } from '@lamma/permissions';

export const userRoom = (id: string) => 'user:' + id;
export function attach(http: HttpServer, db: ReturnType<typeof database>, url: string) {
  const config = environment('realtime');
  const origins = [new URL(config.WEB_URL).origin];
  if (config.NODE_ENV !== 'production') origins.push('http://127.0.0.1:3000');
  const pub = new Redis(url, { maxRetriesPerRequest: 1 });
  const sub = pub.duplicate();
  const io = new Server(http, {
    transports: ['websocket'],
    serveClient: false,
    maxHttpBufferSize: 16384,
    allowRequest: (req, done) => done(null, origins.includes(req.headers.origin ?? '')),
    adapter: createAdapter(pub, sub),
  });
  const game = games(io, db, pub);
  const live = presence(io, db, pub);
  chatTypingListeners(io, db, pub);
  if (featureEnabled('voice_rooms', config)) roomActivityListeners(io, db);
  const feed = pub.duplicate();
  const ready = feed.subscribe(streamChannel);
  feed.on('message', (_, message) => {
    try {
      const event = durableEvent.parse(JSON.parse(message));
      io.local.to(userRoom(event.aggregateId)).emit(event.eventType, event);
    } catch {
      /* Ignore invalid cache messages. */
    }
  });
  io.use(async (socket, next) => {
    const token = /(?:^|;\s*)lamma=([\w-]{43})(?:;|$)/.exec(
      socket.request.headers.cookie ?? '',
    )?.[1];
    if (!token) return next(Error('DENIED'));
    try {
      await Promise.all([ready, live.ready, game.ready]);
      const session = await db.session.findFirst({
        where: {
          tokenHash: createHash('sha256').update(token).digest('hex'),
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: {
          id: true,
          userId: true,
          user: { select: { id: true, state: true, restrictedFeatures: true } },
        },
      });
      if (
        session &&
        !session.user &&
        (await db.gameRoomMember.findFirst({ where: { guestId: session.id, leftAt: null } }))
      ) {
        socket.data = { sessionId: session.id, userId: null };
        return next();
      }
      if (
        !session?.user ||
        !mayUseFeature(session.user, 'realtime') ||
        !ownsResource(session.user.id, session.userId)
      )
        return next(Error('DENIED'));
      socket.data = { sessionId: session.id, userId: session.user.id };
      next();
    } catch {
      next(Error('UNAVAILABLE'));
    }
  });
  // No client-provided room names or join handler.
  io.on('connection', (socket) => {
    if (socket.data.userId) void socket.join(userRoom(socket.data.userId));
  });
  let checking = false;
  async function check() {
    const sockets = [...io.sockets.sockets.values()];
    if (!sockets.length || checking) return;
    checking = true;
    const cutoff = setTimeout(() => sockets.forEach((s) => s.disconnect(true)), 2500);
    try {
      const sessions = await db.session.findMany({
        where: {
          id: { in: [...new Set<string>(sockets.map((s) => s.data.sessionId))] },
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true, user: { select: { id: true, state: true, restrictedFeatures: true } } },
      });
      const active = new Map(sessions.map((s) => [s.id, s.user]));
      for (const socket of sockets) {
        const user = active.get(socket.data.sessionId);
        if (!socket.data.userId && user === null) continue;
        if (!user || !ownsResource(user.id, socket.data.userId) || !mayUseFeature(user, 'realtime'))
          socket.disconnect(true);
      }
    } catch {
      sockets.forEach((s) => s.disconnect(true));
    } finally {
      clearTimeout(cutoff);
      checking = false;
    }
  }
  const timer = setInterval(check, 1000);
  return {
    io,
    async close() {
      clearInterval(timer);
      await io.close();
      await live.close();
      game.close();
      feed.disconnect();
      pub.disconnect();
      sub.disconnect();
    },
  };
}

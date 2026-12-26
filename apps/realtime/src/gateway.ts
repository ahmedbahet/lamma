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
type ActiveSession = {
  id: string;
  userId: string | null;
  accountId: string | null;
  state: string | null;
  restrictedFeatures: string[] | null;
};

function permitted(session: ActiveSession, boundUserId: string | null) {
  const { accountId, state, restrictedFeatures } = session;
  return !!accountId && !!state && !!restrictedFeatures &&
    ownsResource(accountId, session.userId) && ownsResource(accountId, boundUserId) &&
    mayUseFeature({ state, restrictedFeatures }, 'realtime');
}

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
      // One fresh snapshot for the token and its account. No shared auth cache.
      const hash = createHash('sha256').update(token).digest('hex');
      const [session] = await db.$queryRaw<ActiveSession[]>`
        SELECT s.id, s.user_id AS "userId", u.id AS "accountId", u.state::text AS state,
          u.restricted_features AS "restrictedFeatures"
        FROM sessions s LEFT JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${hash} AND s.revoked_at IS NULL AND s.expires_at > ${new Date()}
          AND (s.user_id IS NOT NULL OR EXISTS (
            SELECT 1 FROM game_room_members m JOIN game_guests g ON g.id = m.guest_id
            WHERE m.guest_id = s.id AND m.left_at IS NULL AND NOT m.kicked AND g.user_id IS NULL
          ))`;
      if (session?.userId === null) {
        socket.data = { sessionId: session.id, userId: null };
        return next();
      }
      if (!session || !permitted(session, session.userId)) return next(Error('DENIED'));
      socket.data = { sessionId: session.id, userId: session.userId };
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
      const ids = [...new Set<string>(sockets.map((s) => s.data.sessionId))];
      // A single array bind avoids expanding thousands of IDs for both relations every second.
      const sessions = await db.$queryRaw<ActiveSession[]>`
        SELECT s.id, s.user_id AS "userId", u.id AS "accountId", u.state::text AS state,
          u.restricted_features AS "restrictedFeatures"
        FROM sessions s LEFT JOIN users u ON u.id = s.user_id
        WHERE s.id = ANY(${ids}::uuid[]) AND s.revoked_at IS NULL AND s.expires_at > ${new Date()}
          AND (s.user_id IS NOT NULL OR EXISTS (
            SELECT 1 FROM game_room_members m JOIN game_guests g ON g.id = m.guest_id
            WHERE m.guest_id = s.id AND m.left_at IS NULL AND NOT m.kicked AND g.user_id IS NULL
          ))`;
      const active = new Map(sessions.map((s) => [s.id, s]));
      for (const socket of sockets) {
        const session = active.get(socket.data.sessionId);
        if (socket.data.userId === null && session?.userId === null) continue;
        if (!session || !permitted(session, socket.data.userId))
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

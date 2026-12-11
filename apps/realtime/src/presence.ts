import { disconnected } from '@lamma/api/rooms';
import { randomUUIDv7 } from 'node:crypto';
import type { Server } from 'socket.io';
import type { Redis } from 'ioredis';
import { events, presenceChanged } from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import { allows } from '@lamma/permissions';

const channel = 'lamma:presence:v1';
const expiry = 'presence:expiry';
// Update all leases for one user atomically. Multiple tabs share the transition.
const change = `
local key=KEYS[1]
local tracked=redis.call('ZSCORE',KEYS[2],ARGV[1])
redis.call('ZREMRANGEBYSCORE',key,'-inf',ARGV[2])
if ARGV[3]=='add' then redis.call('ZADD',key,ARGV[2]+30000,ARGV[4])
elseif ARGV[3]=='remove' then redis.call('ZREM',key,ARGV[4]) end
local last=redis.call('ZREVRANGE',key,0,0,'WITHSCORES')
if #last>0 then
 redis.call('PEXPIRE',key,30000)
 redis.call('ZADD',KEYS[2],last[2],ARGV[1])
 if not tracked then redis.call('PUBLISH',ARGV[5],ARGV[6]) end
elseif tracked then
 redis.call('ZREM',KEYS[2],ARGV[1])
 redis.call('PUBLISH',ARGV[5],ARGV[7])
end
return #last`;
export function presence(io: Server, db: ReturnType<typeof database>, redis: Redis) {
  const sub = redis.duplicate();
  const ready = sub.subscribe(channel);
  const pending = new Set<Promise<unknown>>();
  function run(p: Promise<unknown>) {
    pending.add(p);
    void p.catch(() => {}).finally(() => pending.delete(p));
  }
  function touch(id: string, op: string, member = '') {
    const envelope = (online: boolean) =>
      JSON.stringify(
        presenceChanged.parse({
          eventId: randomUUIDv7(),
          eventType: events.presenceChanged,
          aggregateId: id,
          correlationId: randomUUIDv7(),
          occurredAt: new Date().toISOString(),
          schemaVersion: 1,
          payload: { online },
        }),
      );
    return redis.eval(
      change,
      2,
      'presence:user:' + id,
      expiry,
      id,
      Date.now(),
      op,
      member,
      channel,
      envelope(true),
      envelope(false),
    );
  }
  async function deliver(message: string) {
    const event = presenceChanged.parse(JSON.parse(message));
    const ownerId = event.aggregateId;
    if (!event.payload.online && !(await redis.zcard('presence:user:' + ownerId)))
      await disconnected(db, ownerId);
    const ids = [
      ...new Set<string>(
        [...io.sockets.sockets.values()].map((s) => s.data.userId).filter(Boolean),
      ),
    ];
    if (!ids.length) return;
    const profile = await db.userProfile.findUnique({
      where: { userId: ownerId },
      include: { privacy: true, user: { select: { state: true } } },
    });
    const fields = profile?.privacy?.fields;
    if (
      !profile ||
      !['ACTIVE', 'RESTRICTED'].includes(profile.user.state) ||
      profile.privacy?.audience !== 'PUBLIC' ||
      !fields ||
      typeof fields !== 'object' ||
      !('online' in fields) ||
      fields.online !== 'PUBLIC'
    )
      return;
    const viewers = await db.user.findMany({
      where: {
        id: { in: ids },
        outgoingBlocks: { none: { targetId: ownerId } },
        incomingBlocks: { none: { ownerId } },
      },
      select: { id: true, state: true, restrictedFeatures: true },
    });
    const rooms = viewers
      .filter((a) => allows(a, 'profile', { ownerId, audience: 'PUBLIC', blocked: false }))
      .map((a) => 'user:' + a.id);
    if (rooms.length) io.local.to(rooms).emit(event.eventType, event);
  }
  sub.on('message', (_, message) => run(deliver(message)));
  io.on('connection', (socket) => {
    const id = socket.data.userId;
    if (!id) return;
    run(touch(id, 'add', socket.id));
    socket.once('disconnect', () => run(touch(id, 'remove', socket.id)));
  });
  const heartbeat = setInterval(() => {
    for (const socket of io.sockets.sockets.values())
      if (socket.data.userId) run(touch(socket.data.userId, 'add', socket.id));
  }, 10000);
  const sweep = setInterval(
    () =>
      run(
        redis
          .zrangebyscore(expiry, '-inf', Date.now(), 'LIMIT', 0, 100)
          .then((ids) => Promise.all(ids.map((id) => touch(id, 'sweep')))),
      ),
    2000,
  );
  return {
    ready,
    async close() {
      clearInterval(heartbeat);
      clearInterval(sweep);
      sub.disconnect();
      await Promise.allSettled(pending);
    },
  };
}

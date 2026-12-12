import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '@lamma/database';
import { ownsResource } from '@lamma/permissions';
import { matchmakingTicket, type MatchmakingCreate } from '@lamma/validation';
import { createRoom, eligible, roomAction } from '../games/games.repository';

type Ticket = NonNullable<Awaited<ReturnType<Transaction['matchmakingTicket']['findUnique']>>>;
type Queue = Pick<MatchmakingCreate, 'slug' | 'region'>;
const duration = 30000;

export function queueKey({ region, slug }: Queue) {
  return 'matchmaking:' + region + ':' + slug;
}
function result(ticket: Ticket, now: Date) {
  return matchmakingTicket.parse({
    id: ticket.id,
    slug: ticket.slug,
    region: ticket.region,
    roomId: ticket.roomId,
    status: ticket.status === 'WAITING' && ticket.expiresAt <= now ? 'EXPIRED' : ticket.status,
    expiresAt: ticket.expiresAt.toISOString(),
  });
}
async function lock(tx: Transaction, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}
async function ownTicket(tx: Transaction, userId: string, id: string) {
  const found = await tx.matchmakingTicket.findUnique({ where: { id } });
  if (!found || !ownsResource(userId, found.userId)) throw Error('NOT_FOUND');
  return found;
}

export async function readTicket(tx: Transaction, userId: string, id: string, now: Date) {
  const ticket = await ownTicket(tx, userId, id);
  if (ticket.roomId) await roomAction(tx, userId, ticket.roomId, { op: 'view' });
  return result(ticket, now);
}

export async function cancelTicket(tx: Transaction, userId: string, id: string, now: Date) {
  const existing = await ownTicket(tx, userId, id);
  const queue = result(existing, now);
  await lock(tx, queueKey(queue));
  await tx.matchmakingTicket.updateMany({
    where: { id, userId, status: 'WAITING' },
    data: { status: existing.expiresAt <= now ? 'EXPIRED' : 'CANCELLED' },
  });
  return readTicket(tx, userId, id, now);
}

export async function waitingQueue(tx: Transaction, queue: Queue, now: Date, cached?: string[]) {
  return tx.matchmakingTicket.findMany({
    where: {
      region: queue.region,
      slug: queue.slug,
      status: 'WAITING',
      expiresAt: { gt: now },
      ...(cached && { id: { in: cached } }),
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 60,
  });
}

export async function joinQueue(
  tx: Transaction,
  userId: string,
  input: MatchmakingCreate,
  hints: string[],
  now: Date,
) {
  await lock(tx, 'matchmaking:user:' + userId);
  await lock(tx, queueKey(input));
  const prior = await tx.matchmakingTicket.findUnique({ where: { id: input.requestId } });
  if (prior) {
    if (!ownsResource(userId, prior.userId)) throw Error('NOT_FOUND');
    if (prior.slug !== input.slug || prior.region !== input.region) throw Error('CONFLICT');
    return readTicket(tx, userId, prior.id, now);
  }
  await eligible(tx, userId, []);
  await tx.matchmakingTicket.updateMany({
    where: { userId, status: 'WAITING', expiresAt: { lte: now } },
    data: { status: 'EXPIRED' },
  });
  const waiting = await tx.matchmakingTicket.findFirst({ where: { userId, status: 'WAITING' } });
  if (waiting) throw Error('CONFLICT');

  const definition = await tx.gameDefinition.findFirst({
    where: { slug: input.slug, enabled: true },
  });
  const version =
    definition &&
    (await tx.gameVersion.findUnique({
      where: { definitionId_version: { definitionId: definition.id, version: '1' } },
    }));
  if (!version) throw Error('NOT_FOUND');
  const current = await tx.matchmakingTicket.create({
    data: {
      id: input.requestId,
      userId,
      slug: input.slug,
      region: input.region,
      createdAt: now,
      expiresAt: new Date(now.getTime() + duration),
    },
  });
  const group = [current];
  const considered = new Set([current.id]);
  const consider = async (tickets: Ticket[]) => {
    for (const ticket of tickets) {
      if (group.length === version.minPlayers) return;
      if (considered.has(ticket.id)) continue;
      considered.add(ticket.id);
      try {
        await eligible(
          tx,
          ticket.userId,
          group.map((p) => p.userId),
        );
      } catch (error) {
        if (error instanceof Error && error.message === 'NOT_FOUND') continue;
        throw error;
      }
      group.push(ticket);
    }
  };
  if (hints.length) await consider(await waitingQueue(tx, input, now, hints));
  if (group.length < version.minPlayers) await consider(await waitingQueue(tx, input, now));
  if (group.length < version.minPlayers) return result(current, now);

  // Give the oldest ticket the host seat and keep admission on the room's normal path.
  group.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  const [host, ...peers] = group;
  const settings = {
    limit: version.minPlayers,
    rounds: 1,
    timerMs: input.slug === 'quick-reflex' ? 15000 : 180000,
    categories: [],
    difficulty: 'easy',
    chat: false,
    spectators: false,
  };
  const room = await createRoom(tx, host!.userId, {
    slug: input.slug,
    version: version.version,
    requestId: randomUUIDv7(),
    kind: 'PUBLIC_CASUAL',
    settings,
  });
  if (!('roomId' in room)) throw Error('CONFLICT');
  for (const peer of peers) await roomAction(tx, peer.userId, room.roomId, { op: 'join' });
  const updated = await tx.matchmakingTicket.updateMany({
    where: { id: { in: group.map(({ id }) => id) }, status: 'WAITING' },
    data: { status: 'MATCHED', roomId: room.roomId },
  });
  if (updated.count !== group.length) throw Error('CONFLICT');
  return readTicket(tx, userId, current.id, now);
}

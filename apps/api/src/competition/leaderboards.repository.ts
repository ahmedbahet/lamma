import type { database, Transaction } from '@lamma/database';
import { allows, mayUseFeature } from '@lamma/permissions';
import type { LeaderboardQuery } from '@lamma/validation';
import type { Redis } from 'ioredis';
import { actor } from '../profiles/profiles.repository';
import { isProvisional, ratingTier } from './rating';
import { competitiveConfig } from './ranked';

type Db = ReturnType<typeof database>;
type Ladder = { seasonId: string; versionId: string };

async function revision(db: Transaction, ladder: Ladder) {
  const [row] = await db.$queryRaw<{ total: bigint }[]>`
    SELECT COALESCE(SUM(games), 0) AS total FROM player_ratings
    WHERE season_id = ${ladder.seasonId}::uuid AND version_id = ${ladder.versionId}::uuid
  `;
  return String(row?.total ?? 0);
}

async function sorted(db: Db, ladder: Ladder, redis?: Redis) {
  const prefix = 'competition:board:' + ladder.seasonId + ':' + ladder.versionId + ':';
  const observed = await revision(db, ladder);
  const cached = await redis?.zrevrange(prefix + observed, 0, -1).catch(() => []);
  if (cached?.length) return { revision: observed, ids: cached.filter((id) => id !== '-') };
  const snapshot = await db.$transaction(async (tx) => {
    const version = await revision(tx, ladder);
    const entries = await tx.leaderboardEntry.findMany({
      where: { rating: ladder },
      select: { ratingId: true, score: true },
      orderBy: [{ score: 'desc' }, { ratingId: 'desc' }],
    });
    return { version, entries };
  }, { isolationLevel: 'RepeatableRead' });
  if (redis) {
    const key = prefix + snapshot.version;
    const publish = redis.multi().del(key).zadd(key, -1, '-');
    const batchSize = 200;
    for (let i = 0; i < snapshot.entries.length; i += batchSize) {
      publish.zadd(key, ...snapshot.entries.slice(i, i + batchSize).flatMap(({ score, ratingId }) => [score, ratingId]));
    }
    await publish.expire(key, 120).exec().catch(() => undefined);
  }
  return { revision: snapshot.version, ids: snapshot.entries.map((row) => row.ratingId) };
}

export async function board(db: Db, viewer: string, input: LeaderboardQuery, redis?: Redis) {
  const subject = await actor(db, viewer);
  if (!mayUseFeature(subject, 'games')) throw Error('DENIED');
  const config = competitiveConfig(input.slug);
  if (!config) throw Error('NOT_FOUND');
  const now = new Date();
  const season = await db.season.findFirst({
    where: input.seasonId ? { id: input.seasonId } : { startsAt: { lte: now }, endsAt: { gt: now } },
  });
  if (!season) return { items: [], nextCursor: null };
  const definition = await db.gameDefinition.findUnique({ where: { slug: input.slug } });
  if (!definition) return { items: [], nextCursor: null };
  const game = await db.gameVersion.findUnique({
    where: { definitionId_version: { definitionId: definition.id, version: config.version } },
  });
  if (!game) return { items: [], nextCursor: null };

  const sortedBoard = await sorted(db, { seasonId: season.id, versionId: game.id }, redis);
  const [previousRevision, offset] = input.cursor?.split('.') ?? [];
  if (previousRevision && previousRevision !== sortedBoard.revision) throw Error('CONFLICT');
  let position = Number(offset ?? 0);
  const items = [];
  while (position < sortedBoard.ids.length && items.length < input.limit) {
    const chunk = sortedBoard.ids.slice(position, position + 75);
    const rows = await db.playerRating.findMany({
      where: { id: { in: chunk } },
      include: {
        user: {
          select: {
            id: true, state: true, restrictedFeatures: true,
            profile: { select: { username: true, privacy: { select: { audience: true } } } },
            incomingBlocks: { where: { ownerId: viewer }, select: { targetId: true } },
            outgoingBlocks: { where: { targetId: viewer }, select: { ownerId: true } },
          },
        },
      },
    });
    const ordered = new Map(rows.map((row) => [row.id, row]));
    for (const id of chunk) {
      position++;
      const row = ordered.get(id);
      const profile = row?.user.profile;
      if (!row || !profile || !mayUseFeature(row.user, 'profile') || !mayUseFeature(row.user, 'games')) continue;
      if (!allows(subject, 'profile', {
        ownerId: row.userId,
        audience: profile.privacy?.audience ?? 'PUBLIC',
        blocked: Boolean(row.user.incomingBlocks.length || row.user.outgoingBlocks.length),
      })) continue;
      items.push({
        username: profile.username,
        rating: row.rating,
        games: row.games,
        tier: ratingTier(row.rating),
        provisional: isProvisional(row.games),
      });
      if (items.length === input.limit) break;
    }
  }
  return {
    items,
    nextCursor: position < sortedBoard.ids.length ? sortedBoard.revision + '.' + position : null,
  };
}

export async function seasons(db: Transaction, viewer: string) {
  if (!mayUseFeature(await actor(db, viewer), 'games')) throw Error('DENIED');
  const rows = await db.season.findMany({ orderBy: { startsAt: 'desc' }, take: 50 });
  return { items: rows.map((item) => ({
    ...item, startsAt: item.startsAt.toISOString(), endsAt: item.endsAt.toISOString(),
  })) };
}

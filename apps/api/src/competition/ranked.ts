import type { Transaction } from '@lamma/database';
import { rankedGames } from '@lamma/validation';

const approvedVersions = new Map<string, string>(rankedGames.map((slug) => [slug, '1']));

export function competitiveConfig(slug: string) {
  const version = approvedVersions.get(slug);
  if (!version) return null;
  return {
    version,
    settings: {
      limit: 2,
      rounds: 1,
      timerMs: 180000,
      categories: [],
      difficulty: 'easy',
      chat: false,
      spectators: false,
    },
  };
}

export function ratingWindow(waitMs: number) {
  return 100 + 50 * Math.floor(Math.max(0, waitMs) / 5000);
}

export function registerRankedBattle(tx: Transaction, roomId: string, versionId: string, seasonId: string) {
  return tx.battleMatch.create({ data: { roomId, versionId, seasonId, mode: 'RANKED' } });
}

export async function activeSeason(tx: Transaction, now: Date) {
  const where = { startsAt: { lte: now }, endsAt: { gt: now } };
  const existing = await tx.season.findFirst({ where });
  if (existing) return existing;

  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('competition:season', 0))`;
  const current = await tx.season.findFirst({ where });
  if (current) return current;

  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return tx.season.create({
    data: {
      number: year * 100 + month + 1,
      startsAt: new Date(Date.UTC(year, month, 1)),
      endsAt: new Date(Date.UTC(year, month + 1, 1)),
    },
  });
}

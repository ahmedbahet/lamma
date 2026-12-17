import type { Transaction } from '@lamma/database';
import { matchResults } from '@lamma/validation';
import { recordIntegrity } from './integrity.repository';
import { elo } from './rating';

export async function applyRankedResult(tx: Transaction, matchId: string) {
  const match = await tx.gameMatch.findUnique({ where: { id: matchId } });
  if (match?.phase !== 'RESULTS_PERSISTED') return false;
  const battle = await tx.battleMatch.findUnique({ where: { roomId: match.roomId } });
  if (battle?.mode !== 'RANKED' || !battle.seasonId) return false;
  const result = await tx.gameResult.findUniqueOrThrow({ where: { matchId } });
  const { scores, unscored } = matchResults.parse(result.result);
  if (unscored) return false;

  const members = await tx.gameRoomMember.findMany({
    where: { roomId: match.roomId, kicked: false, guestId: null, userId: { not: null } },
    orderBy: { id: 'asc' },
  });
  const [first, second] = members;
  if (members.length !== 2 || !first?.userId || !second?.userId)
    throw Error('INVALID_RANKED_ROSTER');
  const scoreA = scores[first.id];
  const scoreB = scores[second.id];
  if (Object.keys(scores).length !== 2 || scoreA === undefined || scoreB === undefined)
    throw Error('INVALID_RANKED_RESULT');

  const ladder = { seasonId: battle.seasonId, versionId: battle.versionId };
  const key = `competition:ladder:${ladder.seasonId}:${ladder.versionId}`;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  if (await tx.ratingHistory.findFirst({ where: { resultId: result.id } })) return false;

  const ratings = await Promise.all(
    [first.userId, second.userId].map((userId) =>
      tx.playerRating.upsert({
        where: { seasonId_versionId_userId: { ...ladder, userId } },
        create: { ...ladder, userId },
        update: {},
      }),
    ),
  );
  const [a, b] = ratings;
  if (!a || !b) throw Error('INVALID_RANKED_ROSTER');
  const score = scoreA > scoreB ? 1 : scoreA < scoreB ? 0 : 0.5;
  const k = Number(process.env.RANKED_ELO_K ?? 32);
  const updates = [
    { row: a, next: elo(a.rating, b.rating, score, k) },
    { row: b, next: elo(b.rating, a.rating, score === 0.5 ? 0.5 : score === 1 ? 0 : 1, k) },
  ];
  for (const { row, next } of updates) {
    await tx.ratingHistory.create({
      data: { ratingId: row.id, resultId: result.id, before: row.rating, after: next },
    });
    await tx.playerRating.update({
      where: { id: row.id },
      data: { rating: next, games: { increment: 1 } },
    });
    await tx.leaderboardEntry.upsert({
      where: { ratingId: row.id },
      create: { ratingId: row.id, score: next },
      update: { score: next },
    });
  }
  await recordIntegrity(tx, result, first.userId, second.userId);
  return true;
}

import type { Transaction } from '@lamma/database';

type Outcome = -1 | 0 | 1;
const dayMs = 24 * 60 * 60 * 1000;

export function integritySignals(outcomes: Outcome[]) {
  const signals = [];
  if (outcomes.length >= 3) signals.push('REPEATED_OPPONENT');
  const lastFour = outcomes.slice(0, 4);
  if (lastFour.length === 4 && lastFour[0] !== 0 && lastFour.every((item) => item === lastFour[0]))
    signals.push('POSSIBLE_COLLUSION');
  return signals;
}

export async function recordIntegrity(
  tx: Transaction, result: { id: string; createdAt: Date }, firstId: string, secondId: string,
) {
  const [lowUserId, highUserId] = [firstId, secondId].sort();
  const since = new Date(result.createdAt.getTime() - dayMs);
  const outcomes = await tx.$queryRaw<{ outcome: Outcome }[]>`
    SELECT CASE WHEN scores.low > scores.high THEN 1 WHEN scores.low < scores.high THEN -1 ELSE 0 END AS outcome
    FROM game_results r
    JOIN game_matches m ON m.id = r.match_id
    JOIN battle_matches b ON b.room_id = m.room_id AND b.mode = 'RANKED'
    JOIN game_room_members lo ON lo.room_id = m.room_id AND lo.user_id = ${lowUserId}::uuid
    JOIN game_room_members hi ON hi.room_id = m.room_id AND hi.user_id = ${highUserId}::uuid
    CROSS JOIN LATERAL (
      SELECT (r.result->'scores'->>lo.id::text)::double precision AS low,
             (r.result->'scores'->>hi.id::text)::double precision AS high
    ) scores
    WHERE r.created_at BETWEEN ${since} AND ${result.createdAt}
      AND (r.created_at < ${result.createdAt} OR r.id <= ${result.id}::uuid)
      AND scores.low IS NOT NULL AND scores.high IS NOT NULL
      AND EXISTS (SELECT 1 FROM rating_history h WHERE h.result_id = r.id)
    ORDER BY r.created_at DESC, r.id DESC LIMIT 20
  `;
  const kinds = integritySignals(outcomes.map(({ outcome }) => outcome));
  if (kinds.length) await tx.riskSignal.createMany({ data: kinds.map((kind) => ({
    kind, resultId: result.id, lowUserId: lowUserId!, highUserId: highUserId!, sampleSize: outcomes.length,
  })), skipDuplicates: true });
}

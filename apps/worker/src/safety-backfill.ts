import type { database } from '@lamma/database';
import { log } from '@lamma/observability';
import { projectSafetyReport } from './safety-report';
import { intakeModerationCases } from './moderation-intake';

type DB = ReturnType<typeof database>;
type Candidate = {
  source: 'message' | 'story' | 'room' | 'post' | 'game_submission' | 'game_visible';
  sourceKey: string;
  reporterId: string | null;
  guestSeatId: string | null;
  subjectId: string;
};

export async function backfillSafetyReports(db: DB, reporterId: string | null = null) {
  const rows = await db.$queryRaw<Candidate[]>`
    SELECT * FROM (
      SELECT 'message' AS source, r.id::text AS "sourceKey", r.reporter_id AS "reporterId", r.message_id AS "subjectId", NULL::uuid AS "guestSeatId"
      FROM reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'message' AND s.source_key = r.id::text)
      UNION ALL
      SELECT 'story', r.story_id::text || ':' || r.reporter_id::text, r.reporter_id, r.story_id, NULL::uuid
      FROM story_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'story' AND s.source_key = r.story_id::text || ':' || r.reporter_id::text)
      UNION ALL
      SELECT 'room', r.room_id::text || ':' || r.reporter_id::text, r.reporter_id, r.room_id, NULL::uuid
      FROM room_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'room' AND s.source_key = r.room_id::text || ':' || r.reporter_id::text)
      UNION ALL
      SELECT 'post', r.id::text, r.reporter_id, r.post_id, NULL::uuid
      FROM community_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'post' AND s.source_key = r.id::text)
      UNION ALL
      SELECT 'game_submission', r.action_id::text, r.reporter_id, r.round_id, r.guest_seat_id
      FROM game_submission_reports r
      LEFT JOIN users u ON u.id = r.reporter_id
      LEFT JOIN game_room_members m ON m.id = r.guest_seat_id
      WHERE (u.id IS NOT NULL OR m.id IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'game_submission' AND s.source_key = r.action_id::text)
      UNION ALL
      SELECT 'game_visible', r.id::text, r.reporter_id, r.round_id, r.guest_seat_id
      FROM visible_game_reports r
      LEFT JOIN users u ON u.id = r.reporter_id
      LEFT JOIN game_room_members m ON m.id = r.guest_seat_id
      WHERE (u.id IS NOT NULL OR m.id IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'game_visible' AND s.source_key = r.id::text)
    ) candidates WHERE (${reporterId}::uuid IS NULL OR candidates."reporterId" = ${reporterId}::uuid) LIMIT 25
  `;
  for (const { reporterId: actorId, guestSeatId, ...candidate } of rows)
    await db.$transaction((tx) => projectSafetyReport(tx, {
      ...candidate, ...(actorId ? { reporterId: actorId } : { guestSeatId }),
    }));
  return rows.length;
}

export function startSafetyBackfill(db: DB) {
  let running: Promise<unknown> | undefined;
  const tick = () => {
    running ??= backfillSafetyReports(db)
      .then(() => intakeModerationCases(db))
      .catch(() => log('worker_failed')).finally(() => {
      running = undefined;
    });
  };
  const timer = setInterval(tick, 30000);
  tick();
  return { async close() { clearInterval(timer); await running; } };
}

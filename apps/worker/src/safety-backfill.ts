import type { database } from '@lamma/database';
import { log } from '@lamma/observability';
import { projectSafetyReport } from './safety-report';

type DB = ReturnType<typeof database>;
type Candidate = {
  source: 'message' | 'story' | 'room' | 'post' | 'game_submission';
  sourceKey: string;
  reporterId: string;
  subjectId: string;
};

export async function backfillSafetyReports(db: DB, reporterId: string | null = null) {
  const rows = await db.$queryRaw<Candidate[]>`
    SELECT * FROM (
      SELECT 'message' AS source, r.id::text AS "sourceKey", r.reporter_id AS "reporterId", r.message_id AS "subjectId"
      FROM reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'message' AND s.source_key = r.id::text)
      UNION ALL
      SELECT 'story', r.story_id::text || ':' || r.reporter_id::text, r.reporter_id, r.story_id
      FROM story_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'story' AND s.source_key = r.story_id::text || ':' || r.reporter_id::text)
      UNION ALL
      SELECT 'room', r.room_id::text || ':' || r.reporter_id::text, r.reporter_id, r.room_id
      FROM room_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'room' AND s.source_key = r.room_id::text || ':' || r.reporter_id::text)
      UNION ALL
      SELECT 'post', r.id::text, r.reporter_id, r.post_id
      FROM community_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'post' AND s.source_key = r.id::text)
      UNION ALL
      SELECT 'game_submission', r.action_id::text, r.reporter_id, r.round_id
      FROM game_submission_reports r JOIN users u ON u.id = r.reporter_id
      WHERE NOT EXISTS (SELECT 1 FROM safety_reports s WHERE s.source = 'game_submission' AND s.source_key = r.action_id::text)
    ) candidates WHERE (${reporterId}::uuid IS NULL OR candidates."reporterId" = ${reporterId}::uuid) LIMIT 25
  `;
  for (const candidate of rows)
    await db.$transaction((tx) => projectSafetyReport(tx, candidate));
  return rows.length;
}

export function startSafetyBackfill(db: DB) {
  let running: Promise<unknown> | undefined;
  const tick = () => {
    running ??= backfillSafetyReports(db).catch(() => log('worker_failed')).finally(() => {
      running = undefined;
    });
  };
  const timer = setInterval(tick, 30000);
  tick();
  return { async close() { clearInterval(timer); await running; } };
}

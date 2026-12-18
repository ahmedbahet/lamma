import { datingWeights } from '@lamma/config';
import type { Transaction } from '@lamma/database';
import { datingSafetyVersion, type PageQuery } from '@lamma/validation';

export type DatingCandidate = {
  id: string;
  displayName: string;
  age: number;
  region: string | null;
  interests: string[];
  biography: string;
  prompts: unknown;
  photoIds: string[];
  sharedInterests: number;
  confidence: number;
};

export function datingCandidates(
  db: Transaction,
  id: string,
  provider: string,
  now: Date,
  { cursor, limit }: PageQuery,
  targetId?: string,
) {
  const date = now.toISOString().slice(0, 10);
  return db.$queryRaw<DatingCandidate[]>`
    WITH enrolled AS NOT MATERIALIZED (
      SELECT d.*, p.display_name, e.opted_in_at,
        extract(year FROM age(${date}::date, p.birth_date))::int AS age,
        pref.min_age, pref.max_age, pref.genders, pref.regions
      FROM dating_profiles d
      JOIN users u ON u.id = d.user_id
      JOIN user_profiles p ON p.user_id = d.user_id
      JOIN dating_preferences pref ON pref.user_id = d.user_id AND pref.discoverable
      JOIN dating_enrollments e ON e.user_id = d.user_id AND e.safety_version = ${datingSafetyVersion}
      JOIN age_assurance_records a ON a.user_id = d.user_id AND a.provider = ${provider}
      LEFT JOIN user_privacy_settings privacy ON privacy.user_id = d.user_id
      WHERE u.state IN ('ACTIVE','RESTRICTED')
        AND (u.state = 'ACTIVE' OR NOT (u.restricted_features && ARRAY['dating','discovery']))
        AND coalesce(privacy.audience::text, 'PUBLIC') = 'PUBLIC'
        AND extract(year FROM age(${date}::date, p.birth_date)) >= 18
    ), eligible AS (
      SELECT c.*, me.interests AS my_interests, me.games AS my_games, me.language AS my_language
      FROM enrolled me JOIN enrolled c ON c.user_id <> me.user_id
      WHERE me.user_id = ${id}::uuid
        AND (${targetId ?? null}::uuid IS NULL OR c.user_id = ${targetId ?? null}::uuid)
        AND c.age BETWEEN me.min_age AND me.max_age AND me.age BETWEEN c.min_age AND c.max_age
        AND c.gender = ANY(me.genders) AND me.gender = ANY(c.genders)
        AND (cardinality(me.regions) = 0 OR c.region = ANY(me.regions))
        AND (cardinality(c.regions) = 0 OR me.region = ANY(c.regions))
        AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE owner_id = me.user_id AND target_id = c.user_id)
        AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE owner_id = c.user_id AND target_id = me.user_id)
        AND (${targetId ?? null}::uuid IS NOT NULL OR (
          NOT EXISTS (SELECT 1 FROM dating_interactions i WHERE i.actor_id = me.user_id
            AND i.target_id = c.user_id AND i.updated_at >= greatest(me.opted_in_at, c.opted_in_at))
          AND NOT EXISTS (SELECT 1 FROM dating_matches m WHERE m.low_id = least(me.user_id,c.user_id)
            AND m.high_id = greatest(me.user_id,c.user_id))
        ))
    ), signals AS (
      SELECT e.*,
        (SELECT count(DISTINCT lower(x))::int FROM unnest(e.interests) x
          WHERE EXISTS (SELECT 1 FROM unnest(e.my_interests) y WHERE lower(x) = lower(y))) AS shared,
        (SELECT count(DISTINCT lower(x))::int FROM unnest(e.games) x
          WHERE EXISTS (SELECT 1 FROM unnest(e.my_games) y WHERE lower(x) = lower(y))) AS shared_games,
        CASE WHEN cardinality(e.interests) > 0 AND cardinality(e.my_interests) > 0
          THEN ${datingWeights.interests}::int ELSE 0 END AS interest_weight,
        CASE WHEN cardinality(e.games) > 0 AND cardinality(e.my_games) > 0
          THEN ${datingWeights.games}::int ELSE 0 END AS game_weight,
        EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = e.user_id AND s.revoked_at IS NULL
          AND s.expires_at > ${now}::timestamptz
          AND s.created_at >= ${now}::timestamptz - interval '7 days') AS recent
      FROM eligible e
    ), ranked AS (
      SELECT *,
        interest_weight + game_weight AS confidence,
        (coalesce(100.0 * shared / nullif(greatest(cardinality(interests),cardinality(my_interests)), 0), 50) - 50) * interest_weight / 100
        + (coalesce(100.0 * shared_games / nullif(greatest(cardinality(games),cardinality(my_games)), 0), 50) - 50) * game_weight / 100
        + (language = my_language)::int * 2 + recent::int AS score,
        md5(${id}::text || user_id::text || ${date}::text) AS diversity
      FROM signals
    ), position AS (
      SELECT score, diversity, user_id FROM ranked WHERE user_id = ${cursor ?? null}::uuid
    )
    SELECT r.user_id AS id, r.display_name AS "displayName", r.age,
      CASE WHEN r.show_region THEN r.region END AS region, r.interests, r.biography, r.prompts,
      r.photo_ids AS "photoIds", r.shared AS "sharedInterests", r.confidence
    FROM ranked r
    WHERE NOT EXISTS (SELECT 1 FROM position) OR EXISTS (
      SELECT 1 FROM position p WHERE r.score < p.score OR (r.score = p.score AND (r.diversity,r.user_id) > (p.diversity,p.user_id))
    )
    ORDER BY r.score DESC, r.diversity, r.user_id
    LIMIT ${limit + 1}
  `;
}

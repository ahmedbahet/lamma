import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import { feedWeights } from '@lamma/config';
import type { ActivityAction, ActivityQuery, FeedMode, PageQuery } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';
import { roomAction } from '../games/games.repository';
import { feedMode, feedSnapshot } from './feed-preferences.repository';

type ActivityRow = {
  id: string;
  kind: 'GAME_COMPLETED' | 'PUBLIC_ROOM_OPENED';
  actor: { id: string; username: string; displayName: string };
  slug: string;
  roomId: string | null;
  occurredAt: Date;
  reacted: string | null;
};

async function activityRows(
  db: Transaction,
  viewer: string,
  query: PageQuery,
  options?: { target?: string; mode?: FeedMode; snapshot?: Date },
) {
  const target = options?.target ?? null;
  const snapshot = options?.snapshot ?? new Date();
  const personalized = options?.mode === 'personalized';
  const subject = await actor(db, viewer);
  if (!allows(subject, 'discovery', { ownerId: 'activity', blocked: false })) throw Error('DENIED');
  const cursor = query.cursor ?? null;
  const rows = await db.$queryRaw<ActivityRow[]>`
    WITH friends AS (
      SELECT CASE WHEN low_id = ${viewer}::uuid THEN high_id ELSE low_id END AS id
      FROM friendships WHERE low_id = ${viewer}::uuid OR high_id = ${viewer}::uuid
    ), eligible AS MATERIALIZED (
      SELECT a.id, a.kind, a.occurred_at, p.username, p.display_name, a.actor_id, d.slug,
        CASE WHEN a.kind = 'PUBLIC_ROOM_OPENED' THEN r.id ELSE NULL END AS room_id,
        f.reaction, p.interests, privacy.fields
      FROM activity_events a
      JOIN friends ON friends.id = a.actor_id
      JOIN users u ON u.id = a.actor_id
      JOIN user_profiles p ON p.user_id = a.actor_id
      LEFT JOIN user_privacy_settings privacy ON privacy.user_id = a.actor_id
      LEFT JOIN activity_feedback f ON f.event_id = a.id AND f.user_id = ${viewer}::uuid
      JOIN game_rooms r ON r.id = a.room_id AND r.kind = 'PUBLIC_CASUAL'
      JOIN game_configs c ON c.id = r.config_id
      JOIN game_versions v ON v.id = c.version_id
      JOIN game_definitions d ON d.id = v.definition_id AND d.enabled AND d.slug <> 'compatibility'
      WHERE a.occurred_at >= now() - interval '30 days'
        AND a.occurred_at <= ${snapshot}::timestamptz
        AND (${target}::uuid IS NULL OR a.id = ${target}::uuid)
        AND u.state IN ('ACTIVE', 'RESTRICTED')
        AND NOT ('discovery' = ANY(u.restricted_features) OR 'games' = ANY(u.restricted_features))
        AND COALESCE(privacy.audience::text, 'PUBLIC') IN ('PUBLIC', 'FRIENDS')
        AND ((a.kind = 'PUBLIC_ROOM_OPENED' AND a.actor_id = r.creator_id AND r.phase = 'LOBBY')
          OR (a.kind = 'GAME_COMPLETED' AND EXISTS (
            SELECT 1 FROM game_matches m JOIN game_results result ON result.match_id = m.id
            JOIN game_room_members player ON player.room_id = m.room_id
            WHERE m.room_id = r.id AND m.phase = 'RESULTS_PERSISTED'
              AND player.user_id = a.actor_id AND NOT player.kicked
              AND (result.result->'scores') ? player.id::text
              AND NOT (result.result ? 'compatibility' OR result.result ? 'unscored')
          )))
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
          (b.owner_id = ${viewer}::uuid AND b.target_id = a.actor_id) OR
          (b.target_id = ${viewer}::uuid AND b.owner_id = a.actor_id))
        AND NOT EXISTS (SELECT 1 FROM user_mutes m WHERE m.owner_id = ${viewer}::uuid AND m.target_id = a.actor_id)
        AND NOT EXISTS (SELECT 1 FROM activity_hides h WHERE h.user_id = ${viewer}::uuid AND h.event_id = a.id)
    ), public_game_history AS MATERIALIZED (
      SELECT DISTINCT d.slug
      FROM game_room_members m
      JOIN game_rooms r ON r.id = m.room_id AND r.kind = 'PUBLIC_CASUAL'
      JOIN game_matches g ON g.room_id = r.id AND g.phase = 'RESULTS_PERSISTED'
      JOIN game_configs c ON c.id = r.config_id
      JOIN game_versions v ON v.id = c.version_id
      JOIN game_definitions d ON d.id = v.definition_id AND d.enabled
      WHERE ${personalized}::boolean AND m.user_id = ${viewer}::uuid AND NOT m.kicked
        AND m.joined_at BETWEEN ${snapshot}::timestamptz - INTERVAL '30 days' AND ${snapshot}::timestamptz
    ), ranked AS MATERIALIZED (
      SELECT e.*,
        CASE WHEN ${personalized}::boolean THEN
          ${feedWeights.connections}::numeric * (
            0.5 + CASE WHEN e.fields->>'friendsList' IN ('PUBLIC', 'FRIENDS') AND EXISTS (
              SELECT 1 FROM friends mf
              JOIN friendships f ON f.low_id = LEAST(mf.id, e.actor_id) AND f.high_id = GREATEST(mf.id, e.actor_id)
              JOIN users mutual ON mutual.id = mf.id AND mutual.state IN ('ACTIVE', 'RESTRICTED')
              JOIN user_profiles mp ON mp.user_id = mutual.id
              LEFT JOIN user_privacy_settings mv ON mv.user_id = mutual.id
              WHERE COALESCE(mv.audience::text, 'PUBLIC') IN ('PUBLIC', 'FRIENDS')
                AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
                  (b.target_id = mf.id AND b.owner_id IN (e.actor_id, ${viewer}::uuid)) OR
                  (b.owner_id = mf.id AND b.target_id IN (e.actor_id, ${viewer}::uuid)))
            ) THEN 0.5 ELSE 0 END
          ) +
          ${feedWeights.interests}::numeric * (COALESCE(e.fields->>'interests' IN ('PUBLIC', 'FRIENDS'), false) AND EXISTS (
            SELECT 1 FROM user_profiles viewer_profile, unnest(viewer_profile.interests) i, unnest(e.interests) j
            WHERE viewer_profile.user_id = ${viewer}::uuid AND lower(i) = lower(j)
          ))::int +
          ${feedWeights.games}::numeric * (EXISTS (SELECT 1 FROM public_game_history g WHERE g.slug = e.slug))::int +
          ${feedWeights.recency}::numeric * GREATEST(0, 1 - EXTRACT(EPOCH FROM (${snapshot}::timestamptz - e.occurred_at)) / 604800) +
          ${feedWeights.relevance}::numeric * COALESCE((
            SELECT (
              (me.language <> '' AND lower(me.language) = lower(peer.language))::int +
              (me.governorate <> '' AND lower(me.governorate) = lower(peer.governorate))::int
            ) / 2.0
            FROM discovery_preferences me, discovery_preferences peer
            WHERE me.user_id = ${viewer}::uuid AND peer.user_id = e.actor_id AND peer.disclosed
          ), 0)
        ELSE 0 END AS score
      FROM eligible e
    )
    SELECT id, kind::text, occurred_at AS "occurredAt", room_id AS "roomId", slug, reaction AS reacted,
      jsonb_build_object('id', actor_id, 'username', username, 'displayName', display_name) AS actor
    FROM ranked
    WHERE (${cursor}::uuid IS NULL OR (score, occurred_at, id) < (
      SELECT score, occurred_at, id FROM ranked WHERE id = ${cursor}::uuid
    ))
    ORDER BY score DESC, occurred_at DESC, id DESC LIMIT ${query.limit + 1}`;
  return rows.filter((row) =>
    allows(subject, 'discovery', { ownerId: row.actor.id, blocked: false }),
  );
}

export async function activityPage(db: Transaction, viewer: string, query: ActivityQuery) {
  const snapshot = feedSnapshot(query.snapshotAt);
  const mode = await feedMode(db, viewer);
  const rows = await activityRows(db, viewer, query, { snapshot, mode });
  const items = rows
    .slice(0, query.limit)
    .map((item) => ({ ...item, occurredAt: item.occurredAt.toISOString() }));
  return {
    items,
    nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null,
    snapshotAt: snapshot.toISOString(),
  };
}

export async function readActivityComments(db: Transaction, viewer: string, id: string) {
  if (!(await activityRows(db, viewer, { limit: 1 }, { target: id })).length)
    throw Error('NOT_FOUND');
  const rows = await db.$queryRaw<
    {
      id: string;
      displayName: string;
      username: string;
      userId: string;
      text: string;
      createdAt: Date;
    }[]
  >`
    SELECT c.id, c.user_id AS "userId", c.text, c.created_at AS "createdAt", p.username, p.display_name AS "displayName"
    FROM activity_comments c JOIN user_profiles p ON p.user_id = c.user_id
    JOIN users u ON u.id = p.user_id
    LEFT JOIN user_privacy_settings privacy ON privacy.user_id = u.id
    WHERE c.event_id = ${id}::uuid AND u.state IN ('ACTIVE', 'RESTRICTED')
      AND (u.id = ${viewer}::uuid OR COALESCE(privacy.audience::text, 'PUBLIC') = 'PUBLIC'
        OR (privacy.audience = 'FRIENDS' AND EXISTS (SELECT 1 FROM friendships f WHERE
          f.low_id = LEAST(u.id, ${viewer}::uuid) AND f.high_id = GREATEST(u.id, ${viewer}::uuid))))
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
        (b.owner_id = ${viewer}::uuid AND b.target_id = u.id) OR
        (b.target_id = ${viewer}::uuid AND b.owner_id = u.id))
      AND NOT EXISTS (SELECT 1 FROM user_mutes m WHERE m.owner_id = ${viewer}::uuid AND m.target_id = u.id)
    ORDER BY c.created_at DESC, c.id DESC LIMIT 50`;
  return rows.map(({ id, displayName, username, userId, text, createdAt }) => ({
    id,
    actor: { id: userId, displayName, username },
    text,
    createdAt: createdAt.toISOString(),
  }));
}

export async function activityAction(
  tx: Transaction,
  viewer: string,
  eventId: string,
  action: ActivityAction,
) {
  const [item] = await activityRows(tx, viewer, { limit: 1 }, { target: eventId });
  if (!item) throw Error('NOT_FOUND');
  const data = { eventId, userId: viewer };
  const where = { eventId_userId: data };
  switch (action.op) {
    case 'hide':
      await tx.activityHide.upsert({ where, create: data, update: {} });
      break;
    case 'mute': {
      const edge = { ownerId: viewer, targetId: item.actor.id };
      await tx.userMute.upsert({ where: { ownerId_targetId: edge }, create: edge, update: {} });
      break;
    }
    case 'report':
      await tx.activityFeedback.upsert({
        where,
        create: { ...data, report: action.reason },
        update: {},
      });
      break;
    case 'react':
      await tx.activityFeedback.upsert({
        where,
        create: { ...data, reaction: action.emoji },
        update: { reaction: action.emoji },
      });
      break;
    case 'comment': {
      const key = { ...data, clientId: action.clientId };
      await tx.activityComment.upsert({
        where: { eventId_userId_clientId: key },
        create: { ...key, text: action.text },
        update: {},
      });
      break;
    }
    case 'join':
      if (!item.roomId) throw Error('NOT_FOUND');
      await roomAction(tx, viewer, item.roomId, { op: 'join' });
      return { ok: true as const, roomId: item.roomId };
  }
  return { ok: true as const };
}

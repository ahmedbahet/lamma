import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import type { ActivityAction, PageQuery } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';
import { roomAction } from '../games/games.repository';

type ActivityRow = {
  id: string;
  kind: 'GAME_COMPLETED' | 'PUBLIC_ROOM_OPENED';
  actor: { id: string; username: string; displayName: string };
  slug: string;
  roomId: string | null;
  occurredAt: Date;
  reacted: string | null;
};

async function activityRows(db: Transaction, viewer: string, query: PageQuery, target?: string) {
  const subject = await actor(db, viewer);
  if (!allows(subject, 'discovery', { ownerId: 'activity', blocked: false })) throw Error('DENIED');
  const cursor = query.cursor ?? null;
  const rows = await db.$queryRaw<ActivityRow[]>`
    WITH friends AS (
      SELECT CASE WHEN low_id = ${viewer}::uuid THEN high_id ELSE low_id END AS id
      FROM friendships WHERE low_id = ${viewer}::uuid OR high_id = ${viewer}::uuid
    ), eligible AS (
      SELECT a.id, a.kind, a.occurred_at, p.username, p.display_name, a.actor_id, d.slug,
        CASE WHEN a.kind = 'PUBLIC_ROOM_OPENED' THEN r.id ELSE NULL END AS room_id,
        f.reaction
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
        AND u.state IN ('ACTIVE', 'RESTRICTED')
        AND NOT ('discovery' = ANY(u.restricted_features) OR 'games' = ANY(u.restricted_features))
        AND COALESCE(privacy.audience::text, 'PUBLIC') IN ('PUBLIC', 'FRIENDS')
        AND ((a.kind = 'PUBLIC_ROOM_OPENED' AND a.actor_id = r.creator_id AND r.phase = 'LOBBY')
          OR (a.kind = 'GAME_COMPLETED' AND EXISTS (
            SELECT 1 FROM game_matches m WHERE m.room_id = r.id AND m.phase = 'RESULTS_PERSISTED'
          ) AND EXISTS (
            SELECT 1 FROM game_room_members m WHERE m.room_id = r.id AND m.user_id = a.actor_id AND NOT m.kicked
          )))
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
          (b.owner_id = ${viewer}::uuid AND b.target_id = a.actor_id) OR
          (b.target_id = ${viewer}::uuid AND b.owner_id = a.actor_id))
        AND NOT EXISTS (SELECT 1 FROM user_mutes m WHERE m.owner_id = ${viewer}::uuid AND m.target_id = a.actor_id)
        AND NOT EXISTS (SELECT 1 FROM activity_hides h WHERE h.user_id = ${viewer}::uuid AND h.event_id = a.id)
    )
    SELECT id, kind::text, occurred_at AS "occurredAt", room_id AS "roomId", slug, reaction AS reacted,
      jsonb_build_object('id', actor_id, 'username', username, 'displayName', display_name) AS actor
    FROM eligible
    WHERE (${target ?? null}::uuid IS NULL OR id = ${target ?? null}::uuid)
      AND (${cursor}::uuid IS NULL OR (occurred_at, id) < (
        SELECT occurred_at, id FROM eligible WHERE id = ${cursor}::uuid
      ))
    ORDER BY occurred_at DESC, id DESC LIMIT ${query.limit + 1}`;
  return rows.filter((row) =>
    allows(subject, 'discovery', { ownerId: row.actor.id, blocked: false }),
  );
}

export async function activityPage(db: Transaction, viewer: string, query: PageQuery) {
  const rows = await activityRows(db, viewer, query);
  const items = rows
    .slice(0, query.limit)
    .map((item) => ({ ...item, occurredAt: item.occurredAt.toISOString() }));
  return { items, nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null };
}

export async function readActivityComments(db: Transaction, viewer: string, id: string) {
  if (!(await activityRows(db, viewer, { limit: 1 }, id)).length) throw Error('NOT_FOUND');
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
  const [item] = await activityRows(tx, viewer, { limit: 1 }, eventId);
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

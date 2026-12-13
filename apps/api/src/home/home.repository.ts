import type { Transaction } from '@lamma/database';
import { allows, mayUseFeature } from '@lamma/permissions';
import { actor } from '../profiles/profiles.repository';
import { readStory } from '../stories/stories.repository';

type Person = { id: string; displayName: string; username: string };

export async function onlineCandidates(db: Transaction, viewer: string) {
  return db.$queryRaw<Person[]>`
    SELECT u.id, p.display_name AS "displayName", p.username
    FROM friendships f JOIN users u ON u.id = CASE WHEN f.low_id = ${viewer}::uuid THEN f.high_id ELSE f.low_id END
    JOIN user_profiles p ON p.user_id = u.id JOIN user_privacy_settings privacy ON privacy.user_id = u.id
    WHERE (f.low_id = ${viewer}::uuid OR f.high_id = ${viewer}::uuid)
      AND u.state IN ('ACTIVE', 'RESTRICTED') AND NOT 'profile' = ANY(u.restricted_features)
      AND privacy.audience IN ('PUBLIC', 'FRIENDS') AND privacy.fields->>'online' IN ('PUBLIC', 'FRIENDS')
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
        (b.owner_id = ${viewer}::uuid AND b.target_id = u.id) OR
        (b.target_id = ${viewer}::uuid AND b.owner_id = u.id))
    ORDER BY u.id LIMIT 500`;
}

async function storyBar(db: Transaction, viewer: string) {
  const rows = await db.$queryRaw<{ id: string; seen: boolean }[]>`
    WITH sources AS (
      SELECT ${viewer}::uuid AS id
      UNION ALL SELECT CASE WHEN low_id = ${viewer}::uuid THEN high_id ELSE low_id END
      FROM friendships WHERE low_id = ${viewer}::uuid OR high_id = ${viewer}::uuid
    ), permitted AS (
      SELECT DISTINCT ON (s.owner_id) s.id, s.owner_id, s.published_at, v.user_id IS NOT NULL AS seen
      FROM sources JOIN stories s ON s.owner_id = sources.id
      JOIN users u ON u.id = s.owner_id
      JOIN user_profiles p ON p.user_id = u.id
      LEFT JOIN user_privacy_settings privacy ON privacy.user_id = u.id
      LEFT JOIN story_views v ON v.story_id = s.id AND v.user_id = ${viewer}::uuid
      WHERE s.deleted_at IS NULL AND s.expires_at > now()
        AND (s.owner_id = ${viewer}::uuid OR (u.state IN ('ACTIVE', 'RESTRICTED')
          AND NOT ('stories' = ANY(u.restricted_features))
          AND COALESCE(privacy.audience::text, 'PUBLIC') IN ('PUBLIC', 'FRIENDS')
          AND (s.audience IN ('EVERYONE', 'FRIENDS')
            OR (s.audience = 'CLOSE_FRIENDS' AND EXISTS (
              SELECT 1 FROM close_friends cf WHERE cf.owner_id = s.owner_id AND cf.friend_id = ${viewer}::uuid
            ))
            OR (s.audience = 'CUSTOM' AND EXISTS (
              SELECT 1 FROM story_audiences a WHERE a.story_id = s.id AND a.user_id = ${viewer}::uuid
            )))
          AND NOT EXISTS (SELECT 1 FROM story_exclusions e WHERE e.story_id = s.id AND e.user_id = ${viewer}::uuid)
          AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
            (b.owner_id = ${viewer}::uuid AND b.target_id = u.id) OR
            (b.target_id = ${viewer}::uuid AND b.owner_id = u.id))
          AND NOT EXISTS (SELECT 1 FROM user_mutes m WHERE m.owner_id = ${viewer}::uuid AND m.target_id = u.id)))
      ORDER BY s.owner_id, (v.user_id IS NOT NULL), s.published_at ASC, s.id ASC
    )
    SELECT id, seen FROM permitted ORDER BY (owner_id = ${viewer}::uuid) DESC, seen, published_at DESC, id DESC LIMIT 30`;
  const list = await Promise.all(
    rows.map(async ({ id, seen }) => {
      try {
        const { card } = await readStory(db, viewer, id);
        return { id, seen, owner: card.owner };
      } catch (error) {
        if (error instanceof Error && error.message === 'NOT_FOUND') return null;
        throw error;
      }
    }),
  );
  return list.filter((item) => item !== null);
}

export async function overview(db: Transaction, viewer: string) {
  const subject = await actor(db, viewer);
  if (!allows(subject, 'profile', { ownerId: viewer, blocked: false })) throw Error('DENIED');
  const [profile, stories, featured, continuing, friends] = await Promise.all([
    db.userProfile.findUniqueOrThrow({ where: { userId: viewer }, select: { displayName: true } }),
    storyBar(db, viewer),
    db.$queryRaw<{ id: string; slug: string; titleAr: string; titleEn: string }[]>`
      SELECT f.id, f.slug, f.title_ar AS "titleAr", f.title_en AS "titleEn"
      FROM featured_content f JOIN game_definitions d ON d.slug = f.slug AND d.enabled
      WHERE f.active AND f.starts_at <= now() AND f.ends_at > now()
      ORDER BY f.position, f.id LIMIT 6`,
    mayUseFeature(subject, 'games')
      ? db.$queryRaw<{ id: string; slug: string }[]>`
      SELECT r.id, d.slug FROM game_room_members m
      JOIN game_rooms r ON r.id = m.room_id
      JOIN game_configs c ON c.id = r.config_id
      JOIN game_versions v ON v.id = c.version_id
      JOIN game_definitions d ON d.id = v.definition_id AND d.enabled
      WHERE m.user_id = ${viewer}::uuid AND m.left_at IS NULL AND NOT m.kicked
        AND r.phase IN ('LOBBY', 'STARTED')
        AND NOT EXISTS (
          SELECT 1 FROM game_room_members peer JOIN user_blocks b ON
            (b.owner_id = ${viewer}::uuid AND b.target_id = peer.user_id) OR
            (b.target_id = ${viewer}::uuid AND b.owner_id = peer.user_id)
          WHERE peer.room_id = r.id AND peer.left_at IS NULL AND NOT peer.kicked
        )
      ORDER BY m.joined_at DESC, m.id DESC LIMIT 6`
      : [],
    onlineCandidates(db, viewer),
  ]);
  return { displayName: profile.displayName, stories, featured, continuing, friends };
}

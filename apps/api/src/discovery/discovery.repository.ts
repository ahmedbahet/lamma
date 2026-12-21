import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import type { DiscoveryPreferences, DiscoveryQuery } from '@lamma/validation';
import { hasPlusBenefit } from '../payments/subscriptions.repository';
export async function preferences(tx: Transaction, id: string, input?: DiscoveryPreferences) {
  const a = await tx.user.findUniqueOrThrow({
    where: { id },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (!allows(a, 'edit', { ownerId: id, blocked: false })) throw Error('DENIED');
  const select = { language: true, governorate: true, games: true, disclosed: true } as const;
  if (input)
    return tx.discoveryPreferences.upsert({
      where: { userId: id },
      create: { userId: id, ...input },
      update: input,
      select,
    });
  return (
    (await tx.discoveryPreferences.findUnique({ where: { userId: id }, select })) ?? {
      language: '',
      governorate: '',
      games: [],
      disclosed: false,
    }
  );
}
type Candidate = {
  userId: string;
  username: string;
  displayName: string;
  interests: string[];
  mutualFriends: number | null;
  recentPlayer: boolean;
  score: number;
};
export async function discover(tx: Transaction, id: string, q: DiscoveryQuery) {
  const actor = await tx.user.findUniqueOrThrow({
    where: { id },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (!allows(actor, 'discovery', { ownerId: 'discovery', blocked: false })) throw Error('DENIED');
  if (q.minMutualFriends && !(await hasPlusBenefit(tx, id, 'advanced_discovery_filters'))) {
    throw Error('DENIED');
  }
  const interest = q.interest ?? null,
    language = q.language ?? null,
    governorate = q.governorate ?? null,
    game = q.game ?? null,
    cursor = q.cursor ?? null,
    minMutualFriends = q.minMutualFriends ?? null;
  const rows = await tx.$queryRaw<Candidate[]>`
    WITH my_friends AS (
      SELECT CASE WHEN f.low_id = ${id}::uuid THEN f.high_id ELSE f.low_id END AS friend_id
      FROM friendships f WHERE (f.low_id = ${id}::uuid OR f.high_id = ${id}::uuid)
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=${id}::uuid AND b.target_id=CASE WHEN f.low_id=${id}::uuid THEN f.high_id ELSE f.low_id END) OR (b.target_id=${id}::uuid AND b.owner_id=CASE WHEN f.low_id=${id}::uuid THEN f.high_id ELSE f.low_id END))
    ), recent_rooms AS (
      SELECT room_id FROM game_room_members WHERE user_id=${id}::uuid AND joined_at > now() - interval '30 days' ORDER BY joined_at DESC LIMIT 100
    ), eligible AS (
      SELECT p.user_id, p.username, p.display_name,
        CASE WHEN v.fields->>'interests'='PUBLIC' THEN p.interests ELSE ARRAY[]::text[] END AS interests,
        (COALESCE(v.fields->>'friendsList','PRIVATE')='PUBLIC'
          OR (v.fields->>'friendsList'='FRIENDS' AND EXISTS (
            SELECT 1 FROM my_friends mf WHERE mf.friend_id=p.user_id
          ))) AS show_mutual
      FROM user_profiles p JOIN users u ON u.id=p.user_id
      LEFT JOIN user_privacy_settings v ON v.user_id=p.user_id LEFT JOIN discovery_preferences d ON d.user_id=p.user_id
      WHERE p.user_id<>${id}::uuid AND u.state IN ('ACTIVE','RESTRICTED') AND COALESCE(v.audience::text,'PUBLIC')='PUBLIC'
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=${id}::uuid AND b.target_id=p.user_id) OR (b.target_id=${id}::uuid AND b.owner_id=p.user_id))
        AND (${interest}::text IS NULL OR (v.fields->>'interests'='PUBLIC' AND EXISTS (SELECT 1 FROM unnest(p.interests) x WHERE lower(x)=lower(${interest}::text))))
        AND (${language}::text IS NULL OR (d.disclosed AND lower(d.language)=lower(${language}::text)))
        AND (${governorate}::text IS NULL OR (d.disclosed AND lower(d.governorate)=lower(${governorate}::text)))
        AND (${game}::text IS NULL OR (d.disclosed AND EXISTS (SELECT 1 FROM unnest(d.games) x WHERE lower(x)=lower(${game}::text))))
    ), signals AS (
      SELECT e.*,
        CASE WHEN e.show_mutual THEN (SELECT count(*)::int FROM my_friends mf JOIN friendships f ON (f.low_id=e.user_id AND f.high_id=mf.friend_id) OR (f.high_id=e.user_id AND f.low_id=mf.friend_id) WHERE NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=e.user_id AND b.target_id=mf.friend_id) OR (b.target_id=e.user_id AND b.owner_id=mf.friend_id))) ELSE NULL END AS mutual,
        (SELECT count(*)::int FROM unnest(e.interests) x WHERE EXISTS (SELECT 1 FROM user_profiles me, unnest(me.interests) y WHERE me.user_id=${id}::uuid AND lower(x)=lower(y))) AS shared,
        EXISTS (SELECT 1 FROM recent_rooms rr JOIN game_room_members m ON m.room_id=rr.room_id WHERE m.user_id=e.user_id) AS recent
      FROM eligible e
    ), ranked AS (
      SELECT *, COALESCE(mutual,0)*3+shared*2+recent::int AS score FROM signals
      WHERE ${minMutualFriends}::int IS NULL OR mutual >= ${minMutualFriends}::int
    )
    SELECT user_id AS "userId", username, display_name AS "displayName", interests, mutual AS "mutualFriends", recent AS "recentPlayer", score
    FROM ranked r WHERE ${cursor}::uuid IS NULL OR (r.score < (SELECT score FROM ranked WHERE user_id=${cursor}::uuid) OR (r.score=(SELECT score FROM ranked WHERE user_id=${cursor}::uuid) AND r.user_id>${cursor}::uuid))
    ORDER BY r.score DESC, r.user_id ASC LIMIT ${q.limit + 1}`;
  const filtered = rows.filter((r) =>
    allows(actor, 'discovery', { ownerId: r.userId, blocked: false }),
  );
  const data = filtered
    .slice(0, q.limit)
    .map(({ userId, username, displayName, interests, mutualFriends, recentPlayer }) => ({
      userId,
      username,
      displayName,
      interests,
      ...(mutualFriends === null ? {} : { mutualFriends }),
      recentPlayer,
    }));
  return { data, nextCursor: filtered.length > q.limit ? data.at(-1)!.userId : null };
}

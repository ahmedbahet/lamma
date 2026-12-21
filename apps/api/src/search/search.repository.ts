import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import { gameCopy, normalizeArabic } from '@lamma/localization';
import type { SearchQuery } from '@lamma/validation';
type Item = { id: string; label: string; secondary?: string };
export async function search(tx: Transaction, id: string, q: SearchQuery) {
  const actor = await tx.user.findUniqueOrThrow({
    where: { id },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (!allows(actor, 'discovery', { ownerId: 'search', blocked: false })) throw Error('DENIED');
  const wanted = (c: string) => !q.category || q.category === c;
  const cursor = q.cursor ?? null;
  const max = q.limit + 1;
  const users = wanted('users')
    ? await tx.$queryRaw<Item[]>`
    SELECT p.user_id AS id, p.display_name AS label, p.username AS secondary
    FROM user_profiles p JOIN users u ON u.id=p.user_id LEFT JOIN user_privacy_settings v ON v.user_id=p.user_id
    WHERE u.id<>${id}::uuid AND u.state IN ('ACTIVE','RESTRICTED') AND COALESCE(v.audience::text,'PUBLIC')='PUBLIC'
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=${id}::uuid AND b.target_id=u.id) OR (b.target_id=${id}::uuid AND b.owner_id=u.id))
      AND (${cursor}::uuid IS NULL OR p.user_id>${cursor}::uuid)
      AND (strpos(lamma_search_normalize(p.display_name),lamma_search_normalize(${q.q}))>0 OR strpos(lamma_search_normalize(p.username),lamma_search_normalize(${q.q}))>0 OR lamma_search_normalize(p.display_name) % lamma_search_normalize(${q.q}) OR lamma_search_normalize(p.username) % lamma_search_normalize(${q.q}))
    ORDER BY p.user_id LIMIT ${max}`
    : [];
  const communities = wanted('communities')
    ? await tx.$queryRaw<(Item & { ownerId: string })[]>`
    SELECT c.id,c.name AS label,c.creator_id AS "ownerId" FROM communities c
    JOIN users creator ON creator.id=c.creator_id JOIN user_profiles cp ON cp.user_id=creator.id LEFT JOIN user_privacy_settings cv ON cv.user_id=creator.id
    WHERE c.visibility='PUBLIC' AND (${cursor}::uuid IS NULL OR c.id>${cursor}::uuid)
      AND creator.state IN ('ACTIVE','RESTRICTED') AND (c.creator_id=${id}::uuid OR COALESCE(cv.audience::text,'PUBLIC')='PUBLIC')
      AND NOT EXISTS (SELECT 1 FROM community_bans x WHERE x.community_id=c.id AND x.user_id=${id}::uuid)
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=${id}::uuid AND b.target_id=c.creator_id) OR (b.target_id=${id}::uuid AND b.owner_id=c.creator_id))
      AND (strpos(lamma_search_normalize(c.name),lamma_search_normalize(${q.q}))>0 OR lamma_search_normalize(c.name) % lamma_search_normalize(${q.q}))
    ORDER BY c.id LIMIT ${max}`
    : [];
  const definitions = await tx.gameDefinition.findMany({
    where: { enabled: true },
    orderBy: { id: 'asc' },
  });
  const normalize = (v: string) => normalizeArabic(v).toLowerCase();
  const needle = normalize(q.q);
  const localized = (slug: string, locale: 'ar-EG' | 'en') => {
    const value = (gameCopy[locale] as Record<string, unknown>)[slug];
    return typeof value === 'string' ? value : slug;
  };
  const matched = definitions.filter((d) =>
    [d.slug, localized(d.slug, 'ar-EG'), localized(d.slug, 'en')].some((s) =>
      normalize(s).includes(needle),
    ),
  );
  const games = wanted('games')
    ? matched
        .filter((d) => !cursor || d.id > cursor)
        .slice(0, max)
        .map((d) => ({ id: d.id, label: localized(d.slug, q.locale), secondary: d.slug }))
    : [];
  const roomIds = matched.map((d) => d.id);
  const rooms =
    wanted('rooms') && roomIds.length
      ? await tx.$queryRaw<(Item & { slug: string; ownerId: string })[]>`
    SELECT r.id, d.slug AS label, d.slug,r.creator_id AS "ownerId" FROM game_rooms r JOIN game_configs c ON c.id=r.config_id JOIN game_versions v ON v.id=c.version_id JOIN game_definitions d ON d.id=v.definition_id
    JOIN users creator ON creator.id = r.creator_id AND creator.state IN ('ACTIVE','RESTRICTED')
    WHERE r.kind='PUBLIC_CASUAL' AND r.phase='LOBBY' AND d.id=ANY(${roomIds}::uuid[]) AND (${cursor}::uuid IS NULL OR r.id>${cursor}::uuid)
      AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.owner_id=${id}::uuid AND b.target_id=r.creator_id) OR (b.target_id=${id}::uuid AND b.owner_id=r.creator_id))
      AND NOT EXISTS (SELECT 1 FROM game_room_members m JOIN user_blocks b ON (b.owner_id=${id}::uuid AND b.target_id=m.user_id) OR (b.target_id=${id}::uuid AND b.owner_id=m.user_id) WHERE m.room_id=r.id AND m.left_at IS NULL)
    ORDER BY r.id LIMIT ${max}`
      : [];
  const page = (items: Item[]) => ({
    items: items.slice(0, q.limit),
    nextCursor: items.length > q.limit ? items[q.limit - 1]!.id : null,
  });
  return {
    users: page(users.filter((u) => allows(actor, 'discovery', { ownerId: u.id, blocked: false }))),
    games: page(games),
    communities: page(
      communities
        .filter((c) =>
          allows(actor, c.ownerId === id ? 'profile' : 'discovery', {
            ownerId: c.ownerId,
            blocked: false,
            audience: 'PUBLIC',
          }),
        )
        .map(({ id: communityId, label }) => ({ id: communityId, label })),
    ),
    rooms: page(
      rooms
        .filter((r) =>
          allows(actor, r.ownerId === id ? 'profile' : 'discovery', {
            ownerId: r.ownerId,
            blocked: false,
            audience: 'PUBLIC',
          }),
        )
        .map(({ id: roomId, slug }) => ({
          id: roomId,
          label: localized(slug, q.locale),
          secondary: slug,
        })),
    ),
  };
}

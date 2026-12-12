import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import { visibility, type DiscoveryPreferences, type DiscoveryQuery } from '@lamma/validation';
export async function preferences(tx: Transaction, id: string, input?: DiscoveryPreferences) {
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
export async function discover(tx: Transaction, id: string, q: DiscoveryQuery) {
  const actor = await tx.user.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      state: true,
      restrictedFeatures: true,
      profile: { select: { interests: true } },
    },
  });
  if (!allows(actor, 'discovery', { ownerId: 'discovery', blocked: false })) throw Error('DENIED');
  const [edges, blocks, rooms] = await Promise.all([
    tx.friendship.findMany({ where: { OR: [{ lowId: id }, { highId: id }] } }),
    tx.userBlock.findMany({ where: { OR: [{ ownerId: id }, { targetId: id }] } }),
    tx.gameRoomMember.findMany({
      where: { userId: id, joinedAt: { gt: new Date(Date.now() - 30 * 86400000) } },
      select: { roomId: true },
      take: 100,
      orderBy: { joinedAt: 'desc' },
    }),
  ]);
  const excluded = blocks.map((b) => (b.ownerId === id ? b.targetId : b.ownerId));
  excluded.push(id);
  const friendIds = edges
    .map((e) => (e.lowId === id ? e.highId : e.lowId))
    .filter((v) => !excluded.includes(v));
  const [peers, mutualEdges, profiles] = await Promise.all([
    tx.gameRoomMember.findMany({
      where: { roomId: { in: rooms.map((r) => r.roomId) }, userId: { not: null } },
      select: { userId: true },
    }),
    tx.friendship.findMany({
      where: { OR: [{ lowId: { in: friendIds } }, { highId: { in: friendIds } }] },
    }),
    tx.userProfile.findMany({
      where: {
        userId: { notIn: excluded },
        user: { state: { in: ['ACTIVE', 'RESTRICTED'] } },
        OR: [{ privacy: null }, { privacy: { audience: 'PUBLIC' } }],
      },
      include: { privacy: true, discovery: true },
      orderBy: { userId: 'asc' },
    }),
  ]);
  const recent = new Set(peers.map((p) => p.userId));
  const matches = (x: string, y: string) => x.toLocaleLowerCase('en') === y.toLocaleLowerCase('en');
  const ranked = profiles
    .flatMap((p) => {
      if (!allows(actor, 'discovery', { ownerId: p.userId, blocked: false })) return [];
      const fields = visibility.parse(p.privacy?.fields ?? {});
      const interests = fields.interests === 'PUBLIC' ? p.interests : [];
      const d = p.discovery?.disclosed ? p.discovery : null;
      if (
        (q.interest && !interests.some((x) => matches(x, q.interest!))) ||
        (q.language && (!d || !matches(d.language, q.language))) ||
        (q.governorate && (!d || !matches(d.governorate, q.governorate))) ||
        (q.game && (!d || !d.games.some((x) => matches(x, q.game!))))
      )
        return [];
      const mutual =
        fields.friendsList === 'PUBLIC'
          ? mutualEdges.filter((e) => e.lowId === p.userId || e.highId === p.userId).length
          : undefined;
      const shared = interests.filter((v) =>
        actor.profile?.interests.some((x) => matches(x, v)),
      ).length;
      const recentPlayer = recent.has(p.userId);
      return [
        {
          score: (mutual ?? 0) * 3 + shared * 2 + Number(recentPlayer),
          card: {
            userId: p.userId,
            username: p.username,
            displayName: p.displayName,
            interests,
            ...(mutual === undefined ? {} : { mutualFriends: mutual }),
            recentPlayer,
          },
        },
      ];
    })
    .sort((a, b) => b.score - a.score || a.card.userId.localeCompare(b.card.userId));
  const start = q.cursor ? ranked.findIndex((v) => v.card.userId === q.cursor) + 1 : 0;
  if (q.cursor && start === 0) throw Error('INVALID_INPUT');
  const page = ranked.slice(start, start + q.limit);
  return {
    data: page.map((v) => v.card),
    nextCursor: start + q.limit < ranked.length ? page.at(-1)!.card.userId : null,
  };
}

import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import type {
  CommunityCreate,
  CommunityIntent,
  CommunityInteraction,
  CommunityPostCreate,
} from '@lamma/validation';
import { checkCode } from '../games/games.repository';
import { pair } from '../friendships/friendships.repository';
import { actor as profileActor, readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
import { visiblePage, type PageQuery } from '../social-pagination';
import { enqueueReport } from '../safety/reports.repository';
import { recordAccountSignal } from '../safety/risk-signals.repository';

async function pairLock(tx: Transaction, a: string, b: string) {
  const { lowId, highId } = pair(a, b);
  const key = 'friend-pair:' + lowId + ':' + highId;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
}
async function keyLock(tx: Transaction, key: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
}
async function blocked(tx: Transaction, a: string, b: string) {
  if (a === b) return false;
  return !!(await tx.userBlock.findFirst({
    where: {
      OR: [
        { ownerId: a, targetId: b },
        { ownerId: b, targetId: a },
      ],
    },
  }));
}
async function visible(tx: Transaction, viewer: string, target: string) {
  if (viewer === target) return true;
  const username = await tx.userProfile.findUnique({
    where: { userId: target },
    select: { username: true },
  });
  if (!username) return false;
  const [a, p, friendship] = await Promise.all([
    profileActor(tx, viewer),
    readProfile(tx, viewer, username.username),
    tx.friendship.findUnique({ where: { lowId_highId: pair(viewer, target) } }),
  ]);
  return !!p && access(a, p, undefined, !!friendship);
}
async function context(tx: Transaction, actorId: string, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT id FROM communities WHERE id=${id}::uuid FOR UPDATE`;
  const [community, actor, member, ban] = await Promise.all([
    tx.community.findUnique({ where: { id } }),
    tx.user.findUnique({
      where: { id: actorId },
      select: { id: true, state: true, restrictedFeatures: true },
    }),
    tx.communityMember.findUnique({
      where: { communityId_userId: { communityId: id, userId: actorId } },
    }),
    tx.communityBan.findUnique({
      where: { communityId_userId: { communityId: id, userId: actorId } },
    }),
  ]);
  if (
    !community ||
    !actor ||
    ban ||
    (await blocked(tx, actorId, community.creatorId)) ||
    !(await visible(tx, actorId, community.creatorId)) ||
    !allows(actor, 'discovery', {
      ownerId: community.creatorId === actorId ? id : community.creatorId,
      blocked: false,
    })
  )
    throw Error('NOT_FOUND');
  return { community, actor, member };
}
function requireMember(c: Awaited<ReturnType<typeof context>>) {
  if (!c.member) throw Error('NOT_FOUND');
  return c.member;
}
function moderate(c: Awaited<ReturnType<typeof context>>, manage = false) {
  const m = requireMember(c);
  const role = m.role.toLowerCase() as 'owner' | 'admin' | 'moderator' | 'member';
  if (
    !allows(
      { ...c.actor, community: { id: c.community.id, role } },
      manage ? 'manage' : 'moderate',
      { ownerId: c.community.creatorId, communityId: c.community.id, blocked: false },
    )
  )
    throw Error('NOT_FOUND');
}
function view(c: Awaited<ReturnType<typeof context>>) {
  const {
    id,
    creatorId,
    name,
    description,
    category,
    language,
    rules,
    visibility,
    imageId,
    coverId,
  } = c.community;
  return {
    id,
    creatorId,
    name,
    description,
    category,
    language,
    rules,
    visibility,
    imageId,
    coverId,
    role: c.member?.role ?? null,
  };
}
async function readyAssets(tx: Transaction, ownerId: string, ids: (string | null)[]) {
  for (const id of ids)
    if (
      id &&
      !(await tx.mediaAsset.findFirst({
        where: { id, ownerId, state: 'READY', chatOnly: false, storyOnly: false },
      }))
    )
      throw Error('NOT_FOUND');
}
export async function create(tx: Transaction, actorId: string, input: CommunityCreate) {
  await keyLock(tx, 'community-create:' + actorId + ':' + input.requestId);
  const actor = await tx.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { id: true, state: true, restrictedFeatures: true },
  });
  if (!allows(actor, 'discovery', { ownerId: input.requestId, blocked: false }))
    throw Error('DENIED');
  await readyAssets(tx, actorId, [input.imageId, input.coverId]);
  const old = await tx.community.findUnique({
    where: { creatorId_requestId: { creatorId: actorId, requestId: input.requestId } },
  });
  if (old) {
    if (
      Object.entries(input)
        .filter(([key]) => key !== 'requestId')
        .some(([key, value]) => old[key as keyof typeof old] !== value)
    )
      throw Error('CONFLICT');
    return view(await context(tx, actorId, old.id));
  }
  const community = await tx.community.create({ data: { ...input, creatorId: actorId } });
  await tx.communityMember.create({
    data: { communityId: community.id, userId: actorId, role: 'OWNER' },
  });
  return view(await context(tx, actorId, community.id));
}
export async function get(tx: Transaction, actorId: string, id: string) {
  const c = await context(tx, actorId, id);
  if (c.community.visibility === 'PRIVATE' && !c.member) throw Error('NOT_FOUND');
  return view(c);
}
export async function list(tx: Transaction, actorId: string, query: PageQuery) {
  return visiblePage(
    query,
    (cursor) => {
      const after = cursor ?? null;
      return tx.$queryRaw<
        { id: string }[]
      >`SELECT c.id FROM communities c WHERE (${after}::uuid IS NULL OR c.id>${after}::uuid) AND (c.visibility='PUBLIC' OR EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=c.id AND m.user_id=${actorId}::uuid)) ORDER BY c.id LIMIT 50`;
    },
    (row) => row.id,
    async (row) => {
      try {
        return view(await context(tx, actorId, row.id));
      } catch (e) {
        if (!(e instanceof Error) || e.message !== 'NOT_FOUND') throw e;
        return undefined;
      }
    },
  );
}
export async function action(tx: Transaction, actorId: string, id: string, input: CommunityIntent) {
  if (input.op === 'invite')
    await keyLock(tx, 'community-invite:' + actorId + ':' + input.requestId);
  const c = await context(tx, actorId, id, true);
  if (input.op === 'join') {
    if (c.member) return { ok: true as const, status: 'MEMBER' };
    if (c.community.visibility === 'PUBLIC') {
      await tx.communityMember.create({ data: { communityId: id, userId: actorId } });
      return { ok: true as const, status: 'MEMBER' };
    }
    await tx.communityRequest.upsert({
      where: { communityId_userId: { communityId: id, userId: actorId } },
      create: { communityId: id, userId: actorId },
      update: { status: 'PENDING' },
    });
    return { ok: true as const, status: 'PENDING' };
  }
  if (input.op === 'leave') {
    if (c.member?.role === 'OWNER') throw Error('CONFLICT');
    await tx.communityMember.deleteMany({ where: { communityId: id, userId: actorId } });
    return { ok: true as const };
  }
  if (input.op === 'acceptInvite') {
    const invite = await tx.communityInvite.findUnique({ where: { id: input.inviteId } });
    if (!invite || invite.communityId !== id || invite.recipientId !== actorId)
      throw Error('NOT_FOUND');
    await pairLock(tx, actorId, invite.senderId);
    if (!(await visible(tx, actorId, invite.senderId))) throw Error('NOT_FOUND');
    await tx.communityMember.upsert({
      where: { communityId_userId: { communityId: id, userId: actorId } },
      create: { communityId: id, userId: actorId },
      update: {},
    });
    await tx.communityInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    return { ok: true as const, status: 'MEMBER' };
  }
  if (input.op === 'invite') {
    requireMember(c);
    await pairLock(tx, actorId, input.userId);
    const target = await tx.user.findUnique({
      where: { id: input.userId },
      select: { state: true },
    });
    const isBlocked = await blocked(tx, actorId, input.userId);
    if (
      !target ||
      !(await visible(tx, actorId, input.userId)) ||
      !['ACTIVE', 'RESTRICTED'].includes(target.state) ||
      !allows(c.actor, 'invites', { ownerId: input.userId, blocked: isBlocked }) ||
      (await tx.communityBan.findUnique({
        where: { communityId_userId: { communityId: id, userId: input.userId } },
      }))
    )
      throw Error('NOT_FOUND');
    const previous = await tx.communityInvite.findUnique({
      where: { senderId_requestId: { senderId: actorId, requestId: input.requestId } },
    });
    if (previous) {
      if (previous.communityId !== id || previous.recipientId !== input.userId)
        throw Error('CONFLICT');
      return { ok: true as const, id: previous.id };
    }
    const invite = await tx.communityInvite.create({
      data: {
        communityId: id,
        senderId: actorId,
        recipientId: input.userId,
        requestId: input.requestId,
      },
    });
    return { ok: true as const, id: invite.id };
  }
  if (!('userId' in input)) throw Error('INVALID_INPUT');
  moderate(c, input.op === 'role');
  const target = await tx.communityMember.findUnique({
    where: { communityId_userId: { communityId: id, userId: input.userId } },
  });
  if (
    target?.role === 'OWNER' ||
    (c.member?.role === 'MODERATOR' && target && target.role !== 'MEMBER') ||
    (c.member?.role === 'ADMIN' && target?.role === 'ADMIN')
  )
    throw Error('NOT_FOUND');
  if (input.op === 'role') {
    if (!target || (input.role === 'ADMIN' && c.member?.role !== 'OWNER')) throw Error('NOT_FOUND');
    await tx.communityMember.update({
      where: { communityId_userId: { communityId: id, userId: input.userId } },
      data: { role: input.role },
    });
  } else if (input.op === 'ban') {
    await tx.communityBan.upsert({
      where: { communityId_userId: { communityId: id, userId: input.userId } },
      create: { communityId: id, userId: input.userId, actorId },
      update: {},
    });
    await tx.communityMember.deleteMany({ where: { communityId: id, userId: input.userId } });
    await tx.communityRequest.deleteMany({ where: { communityId: id, userId: input.userId } });
  } else if (input.op === 'unban')
    await tx.communityBan.deleteMany({ where: { communityId: id, userId: input.userId } });
  else {
    const request = await tx.communityRequest.findUnique({
      where: { communityId_userId: { communityId: id, userId: input.userId } },
    });
    if (
      !request ||
      request.status !== 'PENDING' ||
      !(await visible(tx, actorId, input.userId)) ||
      (await blocked(tx, c.community.creatorId, input.userId)) ||
      (await tx.communityBan.findUnique({
        where: { communityId_userId: { communityId: id, userId: input.userId } },
      }))
    )
      throw Error('NOT_FOUND');
    await tx.communityRequest.update({
      where: { communityId_userId: { communityId: id, userId: input.userId } },
      data: { status: input.op === 'acceptRequest' ? 'ACCEPTED' : 'DECLINED' },
    });
    if (input.op === 'acceptRequest')
      await tx.communityMember.upsert({
        where: { communityId_userId: { communityId: id, userId: input.userId } },
        create: { communityId: id, userId: input.userId },
        update: {},
      });
  }
  return { ok: true as const };
}
export async function postContext(tx: Transaction, actorId: string, postId: string, allowRemoved = false) {
  const post = await tx.communityPost.findUnique({ where: { id: postId } });
  if (!post || (post.removedAt && !allowRemoved) || !(await visible(tx, actorId, post.authorId)))
    throw Error('NOT_FOUND');
  requireMember(await context(tx, actorId, post.communityId));
  return post;
}
export async function posts(tx: Transaction, actorId: string, id: string, query: PageQuery) {
  requireMember(await context(tx, actorId, id));
  const blocks = await tx.userBlock.findMany({
    where: { OR: [{ ownerId: actorId }, { targetId: actorId }] },
  });
  const excluded = blocks.map((b) => (b.ownerId === actorId ? b.targetId : b.ownerId));
  return visiblePage(
    query,
    (cursor) =>
      tx.communityPost.findMany({
        where: {
          communityId: id,
          authorId: { notIn: excluded },
          removedAt: null,
          ...(cursor ? { id: { gt: cursor } } : {}),
        },
        orderBy: { id: 'asc' },
        take: 50,
      }),
    (r) => r.id,
    async ({ id, authorId, kind, text, payload, createdAt }) =>
      (await visible(tx, actorId, authorId))
        ? { id, authorId, kind, text, payload, createdAt: createdAt.toISOString() }
        : undefined,
  );
}
export async function createPost(
  tx: Transaction,
  actorId: string,
  id: string,
  input: CommunityPostCreate,
) {
  await keyLock(tx, 'community-post:' + actorId + ':' + input.requestId);
  const membership = await context(tx, actorId, id, true);
  requireMember(membership);
  const previous = await tx.communityPost.findUnique({
    where: { authorId_requestId: { authorId: actorId, requestId: input.requestId } },
  });
  if (input.kind === 'PHOTO') await readyAssets(tx, actorId, [input.assetId]);
  if (input.kind === 'GAME_INVITE') {
    if (
      !(await tx.gameRoomMember.findFirst({
        where: { roomId: input.roomId, userId: actorId, host: true, leftAt: null },
      }))
    )
      throw Error('NOT_FOUND');
    await checkCode(tx, input.roomId, input.code);
  }
  const payload =
    input.kind === 'TEXT'
      ? {}
      : input.kind === 'PHOTO'
        ? { assetId: input.assetId }
        : input.kind === 'POLL'
          ? { options: input.options }
          : { roomId: input.roomId, code: input.code };
  if (previous) {
    if (
      previous.communityId !== id ||
      previous.kind !== input.kind ||
      previous.text !== input.text ||
      JSON.stringify(previous.payload) !== JSON.stringify(payload)
    )
      throw Error('CONFLICT');
    return { ok: true as const, id: previous.id };
  }
  const post = await tx.communityPost.create({
    data: {
      communityId: id,
      authorId: actorId,
      requestId: input.requestId,
      kind: input.kind,
      text: input.text,
      payload,
    },
  });
  if (membership.community.visibility === 'PUBLIC' && input.kind === 'TEXT' && input.text.trim()) {
    const copies = await tx.communityPost.findMany({
      where: {
        communityId: id, authorId: actorId, text: input.text, kind: 'TEXT', removedAt: null,
        createdAt: { gte: new Date(post.createdAt.getTime() - 60 * 60 * 1000) },
      },
      select: { id: true },
      take: 3,
    });
    if (copies.length === 3)
      await recordAccountSignal(tx, actorId, 'DUPLICATE_PUBLIC_CONTENT', copies.length);
  }
  return { ok: true as const, id: post.id };
}
export async function interact(
  tx: Transaction,
  actorId: string,
  postId: string,
  input: CommunityInteraction,
) {
  if (input.op === 'comment' || input.op === 'report')
    await keyLock(tx, 'community-comment:' + actorId + ':' + input.requestId);
  const post = await postContext(tx, actorId, postId, input.op === 'resolveReport');
  if (input.op === 'remove' || input.op === 'resolveReport') {
    moderate(await context(tx, actorId, post.communityId));
    if (input.op === 'remove')
      await tx.communityPost.update({ where: { id: postId }, data: { removedAt: new Date() } });
    else {
      const result = await tx.communityReport.updateMany({
        where: { id: input.reportId, postId, resolvedAt: null },
        data: { resolvedAt: new Date() },
      });
      if (!result.count) throw Error('NOT_FOUND');
    }
    return { ok: true as const };
  }
  if (input.op === 'report') {
    const old = await tx.communityReport.findUnique({
      where: { reporterId_requestId: { reporterId: actorId, requestId: input.requestId } },
    });
    if (old) {
      if (old.postId !== postId || old.reason !== input.reason) throw Error('CONFLICT');
      await enqueueReport(tx, {
        source: 'post', sourceKey: old.id, reporterId: actorId, subjectId: postId,
      });
      return { ok: true as const, id: old.id };
    }
    const report = await tx.communityReport.create({
      data: { postId, reporterId: actorId, requestId: input.requestId, reason: input.reason },
    });
    await enqueueReport(tx, {
      source: 'post', sourceKey: report.id, reporterId: actorId, subjectId: postId,
    });
    return { ok: true as const, id: report.id };
  }
  if (input.op === 'comment') {
    const previous = await tx.communityComment.findUnique({
      where: { authorId_requestId: { authorId: actorId, requestId: input.requestId } },
    });
    if (previous) {
      if (previous.postId !== postId || previous.text !== input.text) throw Error('CONFLICT');
      return { ok: true as const, id: previous.id };
    }
    const comment = await tx.communityComment.create({
      data: { postId, authorId: actorId, requestId: input.requestId, text: input.text },
    });
    return { ok: true as const, id: comment.id };
  }
  if (input.op === 'react')
    await tx.communityReaction.upsert({
      where: { postId_userId: { postId, userId: actorId } },
      create: { postId, userId: actorId, reaction: input.reaction },
      update: { reaction: input.reaction },
    });
  else {
    const options =
      typeof post.payload === 'object' && post.payload && !Array.isArray(post.payload)
        ? post.payload.options
        : null;
    if (post.kind !== 'POLL' || !Array.isArray(options) || input.option >= options.length)
      throw Error('INVALID_INPUT');
    await tx.communityVote.upsert({
      where: { postId_userId: { postId, userId: actorId } },
      create: { postId, userId: actorId, option: input.option },
      update: { option: input.option },
    });
  }
  return { ok: true as const };
}
export async function postDetails(
  tx: Transaction,
  actorId: string,
  postId: string,
  query: PageQuery,
) {
  await postContext(tx, actorId, postId);
  const blocks = await tx.userBlock.findMany({
    where: { OR: [{ ownerId: actorId }, { targetId: actorId }] },
  });
  const excluded = blocks.map((b) => (b.ownerId === actorId ? b.targetId : b.ownerId));
  const [comments, reactions, votes] = await Promise.all([
    visiblePage(
      query,
      (cursor) =>
        tx.communityComment.findMany({
          where: {
            postId,
            authorId: { notIn: excluded },
            ...(cursor ? { id: { gt: cursor } } : {}),
          },
          orderBy: { id: 'asc' },
          take: 50,
        }),
      (r) => r.id,
      async ({ id, authorId, text, createdAt }) =>
        (await visible(tx, actorId, authorId))
          ? { id, authorId, text, createdAt: createdAt.toISOString() }
          : undefined,
    ),
    tx.communityReaction.groupBy({
      by: ['reaction'],
      where: { postId, userId: { notIn: excluded } },
      _count: true,
    }),
    tx.communityVote.groupBy({
      by: ['option'],
      where: { postId, userId: { notIn: excluded } },
      _count: true,
    }),
  ]);
  return {
    comments,
    reactions: reactions.map((r) => ({ reaction: r.reaction, count: r._count })),
    votes: votes.map((v) => ({ option: v.option, count: v._count })),
  };
}
export async function requests(tx: Transaction, actorId: string, id: string, query: PageQuery) {
  const c = await context(tx, actorId, id);
  moderate(c);
  return visiblePage(
    query,
    (cursor) =>
      tx.communityRequest.findMany({
        where: {
          communityId: id,
          status: 'PENDING',
          ...(cursor ? { userId: { gt: cursor } } : {}),
        },
        select: { userId: true },
        orderBy: { userId: 'asc' },
        take: 50,
      }),
    (row) => row.userId,
    async (row) =>
      !(await blocked(tx, actorId, row.userId)) &&
      !(await blocked(tx, c.community.creatorId, row.userId)) &&
      (await visible(tx, actorId, row.userId))
        ? row
        : undefined,
  );
}
export async function reports(tx: Transaction, actorId: string, id: string, query: PageQuery) {
  moderate(await context(tx, actorId, id));
  return visiblePage(
    query,
    (cursor) => {
      const after = cursor ?? null;
      return tx.$queryRaw<
        { id: string; postId: string; authorId: string; reason: string }[]
      >`SELECT r.id,r.post_id AS "postId",p.author_id AS "authorId",r.reason FROM community_reports r JOIN community_posts p ON p.id=r.post_id WHERE p.community_id=${id}::uuid AND r.resolved_at IS NULL AND (${after}::uuid IS NULL OR r.id>${after}::uuid) ORDER BY r.id LIMIT 50`;
    },
    (r) => r.id,
    async ({ id: reportId, postId, authorId, reason }) =>
      (await visible(tx, actorId, authorId)) ? { id: reportId, postId, reason } : undefined,
  );
}
export async function members(tx: Transaction, actorId: string, id: string, query: PageQuery) {
  requireMember(await context(tx, actorId, id));
  const edges = await tx.userBlock.findMany({
    where: { OR: [{ ownerId: actorId }, { targetId: actorId }] },
  });
  const excluded = edges.map((v) => (v.ownerId === actorId ? v.targetId : v.ownerId));
  return visiblePage(
    query,
    (cursor) =>
      tx.communityMember.findMany({
        where: { communityId: id, userId: { notIn: excluded, ...(cursor ? { gt: cursor } : {}) } },
        select: { userId: true, role: true },
        orderBy: { userId: 'asc' },
        take: 50,
      }),
    (r) => r.userId,
    async (r) => ((await visible(tx, actorId, r.userId)) ? r : undefined),
  );
}
export async function bans(tx: Transaction, actorId: string, id: string, query: PageQuery) {
  moderate(await context(tx, actorId, id));
  return visiblePage(
    query,
    (cursor) =>
      tx.communityBan.findMany({
        where: { communityId: id, ...(cursor ? { userId: { gt: cursor } } : {}) },
        select: { userId: true },
        orderBy: { userId: 'asc' },
        take: 50,
      }),
    (r) => r.userId,
    async (r) => ((await visible(tx, actorId, r.userId)) ? r : undefined),
  );
}
export async function invites(tx: Transaction, actorId: string, query: PageQuery) {
  return visiblePage(
    query,
    (cursor) =>
      tx.communityInvite.findMany({
        where: {
          recipientId: actorId,
          acceptedAt: null,
          ...(cursor ? { id: { gt: cursor } } : {}),
        },
        select: { id: true, communityId: true, senderId: true },
        orderBy: { id: 'asc' },
        take: 50,
      }),
    (row) => row.id,
    async (row) => {
      if (!(await visible(tx, actorId, row.senderId))) return undefined;
      try {
        await context(tx, actorId, row.communityId);
        return row;
      } catch (e) {
        if (!(e instanceof Error) || e.message !== 'NOT_FOUND') throw e;
        return undefined;
      }
    },
  );
}

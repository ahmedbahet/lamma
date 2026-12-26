import type { Transaction } from '@lamma/database';
import { allows, canAccessConversation, mayUseFeature } from '@lamma/permissions';
import { pair } from '../friendships/friendships.repository';

export async function lockPairs(tx: Transaction, id: string, peers: string[]) {
  const keys = [
    ...new Set(
      peers
        .filter((peer) => peer !== id)
        .map((peer) => {
          const { lowId, highId } = pair(id, peer);
          return `friend-pair:${lowId}:${highId}`;
        }),
    ),
  ].sort();
  for (const key of keys) {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }
}

export async function blockers(tx: Transaction, id: string) {
  const edges = await tx.userBlock.findMany({
    where: { OR: [{ ownerId: id }, { targetId: id }] },
    select: { ownerId: true, targetId: true },
  });
  return new Set(edges.map((edge) => (edge.ownerId === id ? edge.targetId : edge.ownerId)));
}

export async function activeActor(tx: Transaction, userId: string) {
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user || !mayUseFeature(user, 'messages')) throw Error('NOT_FOUND');
  return user;
}

export async function context(
  tx: Transaction,
  userId: string,
  conversationId: string,
  write = false,
  scope: 'social' | 'dating' = 'social',
) {
  // Use the friendship module's lock for direct contact and the row lock for membership and sequencing.
  if (write) {
    // Resolve the lock keys in one membership-scoped read. Recheck access after locking.
    const [direct] = await tx.$queryRaw<{ lowId: string | null; highId: string | null }[]>`
      SELECT c.low_id AS "lowId", c.high_id AS "highId"
      FROM conversation_members m JOIN conversations c ON c.id = m.conversation_id
      WHERE m.user_id = ${userId}::uuid AND m.conversation_id = ${conversationId}::uuid
        AND m.removed_at IS NULL`;
    if (!direct) throw Error('NOT_FOUND');
    if (direct.lowId && direct.highId && [direct.lowId, direct.highId].includes(userId))
      await lockPairs(tx, userId, [direct.lowId, direct.highId]);
    await tx.$queryRaw`SELECT id FROM conversations WHERE id=${conversationId}::uuid FOR UPDATE`;
  }
  const member = await tx.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: {
      user: true,
      role: true,
      preference: true,
      conversation: { include: { request: true } },
    },
  });
  if (!member || !canAccessConversation(member.user, member)) throw Error('NOT_FOUND');
  const conversation = member.conversation;
  if ((conversation.kind === 'DATING') !== (scope === 'dating')) throw Error('NOT_FOUND');
  const blocked = await blockers(tx, userId);
  if (conversation.kind === 'DIRECT') {
    const peerId = conversation.lowId === userId ? conversation.highId : conversation.lowId;
    if (
      !peerId ||
      !allows(member.user, 'messages', { ownerId: peerId, blocked: blocked.has(peerId) })
    )
      throw Error('NOT_FOUND');
    const peer = await tx.user.findUnique({
      where: { id: peerId },
      select: { state: true, restrictedFeatures: true },
    });
    if (
      !peer ||
      !mayUseFeature(peer, 'messages') ||
      ['DECLINED', 'REPORTED'].includes(conversation.request?.status ?? '')
    )
      throw Error('NOT_FOUND');
  }
  return { member, conversation, blocked };
}

export type ChatContext = Awaited<ReturnType<typeof context>>;

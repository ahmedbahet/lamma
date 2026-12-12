import type { Transaction } from '@lamma/database';
import { canAccessConversation } from '@lamma/permissions';

export async function currentChatRecipient(
  tx: Transaction,
  userId: string,
  conversationId: string,
  actorId: string,
  sequence?: number,
) {
  const [member, block] = await Promise.all([
    tx.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: { user: true, preference: true, conversation: { include: { request: true } } },
    }),
    tx.userBlock.findFirst({
      where: {
        OR: [
          { ownerId: userId, targetId: actorId },
          { ownerId: actorId, targetId: userId },
        ],
      },
      select: { ownerId: true },
    }),
  ]);
  if (
    !member ||
    !canAccessConversation(member.user, member, !!block) ||
    (sequence !== undefined && member.joinedSequence > sequence)
  )
    return null;
  return member;
}

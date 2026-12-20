import type { Transaction } from '@lamma/database';
import { defaultInteractionSettings, interactionSettings, type InteractionSettings } from '@lamma/validation';
import { areFriends } from '../profiles/profiles.repository';

const fields = {
  friendRequests: true, messageRequests: true, incomingCalls: true,
  roomInvitations: true, shareReadReceipts: true,
} as const;

export async function getInteractionSettings(tx: Transaction, userId: string) {
  const saved = await tx.userInteractionSettings.findUnique({ where: { userId }, select: fields });
  return saved ? interactionSettings.parse(saved) : defaultInteractionSettings;
}

export async function saveInteractionSettings(tx: Transaction, userId: string, patch: Partial<InteractionSettings>) {
  return interactionSettings.parse(await tx.userInteractionSettings.upsert({
    where: { userId }, create: { userId, ...patch }, update: patch, select: fields,
  }));
}

type Incoming = 'friendRequests' | 'messageRequests' | 'incomingCalls' | 'roomInvitations';

async function shareEligibleFriend(tx: Transaction, actorId: string, targetId: string) {
  const rows = await tx.$queryRaw<{ allowed: boolean }[]>`
    SELECT EXISTS (
      SELECT 1
      FROM friendships a
      JOIN friendships b ON
        (CASE WHEN a.low_id = ${actorId}::uuid THEN a.high_id ELSE a.low_id END) =
        (CASE WHEN b.low_id = ${targetId}::uuid THEN b.high_id ELSE b.low_id END)
      JOIN users mutual ON mutual.id = CASE WHEN a.low_id = ${actorId}::uuid THEN a.high_id ELSE a.low_id END
      WHERE (a.low_id = ${actorId}::uuid OR a.high_id = ${actorId}::uuid)
        AND (b.low_id = ${targetId}::uuid OR b.high_id = ${targetId}::uuid)
        AND mutual.state IN ('ACTIVE', 'RESTRICTED')
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks block
          WHERE (block.owner_id = mutual.id AND block.target_id IN (${actorId}::uuid, ${targetId}::uuid))
             OR (block.target_id = mutual.id AND block.owner_id IN (${actorId}::uuid, ${targetId}::uuid))
        )
    ) AS allowed
  `;
  return rows[0]?.allowed === true;
}

// This narrows permission after the feature's own visibility and block requirements.
export async function acceptsInteraction(tx: Transaction, actorId: string, targetId: string, kind: Incoming) {
  const settings = await getInteractionSettings(tx, targetId);
  switch (settings[kind]) {
    case 'ANYONE': return true;
    case 'FRIENDS': return areFriends(tx, actorId, targetId);
    case 'MUTUAL_FRIENDS': return shareEligibleFriend(tx, actorId, targetId);
    case 'NONE': return false;
  }
}

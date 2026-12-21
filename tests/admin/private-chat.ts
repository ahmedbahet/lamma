import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '../../packages/database/src';
import { encryptText, messageKey } from '../../apps/api/src/messaging/cipher';

export async function privateChat(tx: Transaction) {
  const lowId = randomUUIDv7(),
    highId = randomUUIDv7(),
    conversationId = randomUUIDv7();
  const members = [lowId, highId].sort();
  await tx.user.createMany({ data: members.map((id) => ({ id, state: 'ACTIVE' as const })) });
  await tx.conversation.create({
    data: {
      id: conversationId,
      kind: 'DIRECT',
      creatorId: lowId,
      lowId: members[0],
      highId: members[1],
      nextSequence: 3,
      members: { create: members.map((userId) => ({ userId })) },
    },
  });
  const marker = 'synthetic-' + randomUUIDv7();
  const messages = members.map((senderId, i) => {
    const identity = { conversationId, senderId, clientId: randomUUIDv7() };
    return {
      ...identity,
      sequence: i + 1,
      ciphertext: encryptText(messageKey(), identity, marker),
    };
  });
  await tx.message.createMany({ data: messages });
  return {
    members,
    conversationId,
    marker,
    ciphertexts: messages.map((m) => m.ciphertext.toString('base64')),
  };
}

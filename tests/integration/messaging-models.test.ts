import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('enforces ordered sequences, send keys, and same-conversation replies', async () => {
  const f = await fixture();
  const ids: string[] = [];
  try {
    const a = await f.account();
    const b = await f.account();
    const start = (creatorId: string) =>
      f.db.conversation.create({
        data: { kind: 'GROUP', creatorId, name: 'Synthetic chat', creationKey: randomUUID() },
      });
    const group = await start(a.id);
    const other = await start(b.id);
    ids.push(group.id, other.id);
    const data = {
      conversationId: group.id,
      senderId: a.id,
      clientId: randomUUID(),
      sequence: 1,
      ciphertext: Buffer.from('opaque fixture'),
    };
    const first = await f.db.message.create({ data });
    await expect(
      f.db.message.create({ data: { ...data, sequence: 2 } }),
    ).rejects.toThrow();
    await expect(
      f.db.message.create({ data: { ...data, clientId: randomUUID() } }),
    ).rejects.toThrow();
    await expect(
      f.db.message.create({
        data: { ...data, conversationId: other.id, replyToId: first.id },
      }),
    ).rejects.toThrow();
    await expect(
      f.db.message.update({ where: { id: first.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow();
  } finally {
    await f.db.conversation.deleteMany({ where: { id: { in: ids } } });
    await f.close();
  }
}, 20000);

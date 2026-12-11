import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHmac, randomBytes } from 'node:crypto';
import { WhatsAppCloudAdapter, type Incoming } from '../../apps/auth-gateway/src/providers';

it('authenticates the original webhook bytes, checks recipient and deduplicates provider IDs', async () => {
  const raw = readFileSync(new URL('./fixtures/whatsapp.json', import.meta.url));
  const secret = randomBytes(32).toString('hex');
  const signature = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  const messages: Incoming[] = [];
  const accept = async (message: Incoming) => {
    messages.push(message);
    return true;
  };
  const adapter = new WhatsAppCloudAdapter(secret, 'fixture-id');
  expect(await adapter.receive({ raw, signature }, accept)).toBe(1);
  expect(messages).toMatchObject([
    { purpose: 'login', sender: '+201000000000', messageId: 'wamid.fixture' },
  ]);
  expect(await new WhatsAppCloudAdapter(secret, 'other').receive({ raw, signature }, accept)).toBe(
    0,
  );
  await expect(
    adapter.receive({ raw: Buffer.concat([raw, Buffer.from(' ')]), signature }, accept),
  ).rejects.toThrow('signature');
  expect(messages).toHaveLength(1);
});

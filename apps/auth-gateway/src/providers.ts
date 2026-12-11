import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const message = z.object({
  id: z.string().min(1).max(256),
  from: z.string().regex(/^[1-9]\d{7,14}$/),
  type: z.literal('text'),
  text: z.object({ body: z.string().max(512) }),
});
const webhook = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }),
            messages: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});
export const incoming = z.strictObject({
  provider: z.enum(['whatsapp', 'mock']),
  messageId: z.string().min(1).max(256),
  sender: z.e164(),
  purpose: z.enum(['register', 'login', 'recovery', 'phone_change']),
  code: z.string().regex(/^LM-[A-Za-z0-9_-]{22}$/),
});
export type Incoming = z.infer<typeof incoming>;
// The receiver inserts the receipt and applies the message in one transaction.
export type Receiver = (message: Incoming) => Promise<boolean>;
export interface VerificationProvider<T> {
  receive(input: T, accept: Receiver): Promise<number>;
}
export class MockProvider implements VerificationProvider<unknown> {
  constructor() {
    if (!['development', 'test'].includes(process.env.NODE_ENV ?? 'development'))
      throw Error('Mock provider disabled');
  }
  async receive(input: unknown, accept: Receiver) {
    const parsed = incoming.extend({ provider: z.literal('mock') }).parse(input);
    return Number(await accept(parsed));
  }
}
export class WhatsAppCloudAdapter implements VerificationProvider<{
  raw: Buffer;
  signature: string;
}> {
  constructor(
    private readonly secret: string,
    private readonly numberId: string,
  ) {
    if (!secret || !numberId) throw Error('Provider unavailable');
  }
  async receive({ raw, signature }: { raw: Buffer; signature: string }, accept: Receiver) {
    const expected = createHmac('sha256', this.secret).update(raw).digest();
    if (
      !/^sha256=[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))
    )
      throw Error('Invalid signature');
    const body = webhook.parse(JSON.parse(raw.toString('utf8')));
    const seen = new Set<string>();
    let count = 0;
    for (const entry of body.entry)
      for (const { field, value } of entry.changes) {
        if (field !== 'messages' || value.metadata.phone_number_id !== this.numberId) continue;
        for (const item of value.messages ?? []) {
          const result = message.safeParse(item);
          if (!result.success) continue;
          const { id, from, text } = result.data;
          const match =
            /^LAMMA (LOGIN|REGISTER|RECOVERY|PHONE_CHANGE)\r?\n\r?\nVerification: (LM-[\w-]{22})\r?\n\r?\nI requested this login myself\.$/.exec(
              text.body.trim(),
            );
          if (!match || seen.has(id)) continue;
          seen.add(id);
          const parsed = incoming.parse({
            provider: 'whatsapp',
            sender: '+' + from,
            messageId: id,
            purpose: match[1]?.toLowerCase(),
            code: match[2],
          });
          count += Number(await accept(parsed));
        }
      }
    return count;
  }
}
export interface SmsProvider {
  send(phone: string, code: string): Promise<void>;
}
export class DisabledSmsProvider implements SmsProvider {
  async send(): Promise<void> {
    throw Error('SMS unavailable');
  }
}

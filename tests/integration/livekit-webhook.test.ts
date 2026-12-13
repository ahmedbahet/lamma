import { createHash, createHmac, randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('preserves the signed LiveKit body and stores one receipt under concurrent delivery', async () => {
  const f = await fixture();
  const messageId = 'EV_' + randomUUIDv7();
  const body = JSON.stringify({ event: 'room_started', id: messageId });
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const jwt = [
    encode({ alg: 'HS256' }),
    encode({
      iss: process.env.LIVEKIT_API_KEY || 'devkey',
      exp: Math.floor(Date.now() / 1000) + 60,
      sha256: createHash('sha256').update(body).digest('base64'),
    }),
  ].join('.');
  const signature = createHmac('sha256', process.env.LIVEKIT_API_SECRET || 'secret')
    .update(jwt)
    .digest('base64url');
  const deliver = (raw: string) =>
    fetch(f.base + 'webhooks/livekit', {
      method: 'POST',
      headers: {
        'content-type': 'application/webhook+json',
        authorization: jwt + '.' + signature,
      },
      body: raw,
    });
  const receipt = { provider: 'livekit', messageId };
  try {
    expect((await deliver(body + '\n')).status).toBe(403);
    const responses = await Promise.all([deliver(body), deliver(body)]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(await f.db.webhookReceipt.count({ where: receipt })).toBe(1);
  } finally {
    await f.db.webhookReceipt.deleteMany({ where: receipt });
    await f.close();
  }
});

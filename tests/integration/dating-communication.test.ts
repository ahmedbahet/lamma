import { randomUUIDv7 } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import { datingFixture } from './dating-fixture';

it('opens a dating-only encrypted conversation after both consents and gates it after withdrawal or unmatch', async () => {
  const f = await datingFixture('qena');
  let matchId: string | undefined;
  try {
    const [a, b, c] = await Promise.all([
      f.participant('woman'),
      f.participant('man'),
      f.participant('woman'),
    ]);
    const ids = a.id < b.id ? { lowId: a.id, highId: b.id } : { lowId: b.id, highId: a.id };
    const match = await f.db.datingMatch.create({ data: ids });
    matchId = match.id;
    const path = 'dating/matches/' + matchId + '/chat';
    const message = { clientId: randomUUIDv7(), text: 'Synthetic private dating text' };
    expect((await a.request(path, 'POST', message)).status).toBe(403);
    expect((await a.request(path + '/consent', 'PUT', { enabled: true })).status).toBe(200);
    expect((await (await b.request(path)).json()).data).toEqual({
      consented: false,
      messages: null,
    });
    const both = await Promise.all([
      a.request(path + '/consent', 'PUT', { enabled: true }),
      b.request(path + '/consent', 'PUT', { enabled: true }),
    ]);
    expect(both.map(({ status }) => status)).toEqual([200, 200]);
    expect((await c.request(path)).status).toBe(404);
    const sent = await a.request(path, 'POST', message);
    expect(sent.status).toBe(200);
    const { id: messageId } = (await sent.json()).data;
    expect((await (await a.request(path, 'POST', message)).json()).data.id).toBe(messageId);
    expect((await (await b.request(path)).json()).data.messages.items).toMatchObject([
      { id: messageId, text: message.text },
    ]);
    const conversations = await f.db.conversation.findMany({ where: { datingMatchId: matchId } });
    expect(conversations).toHaveLength(1);
    expect(conversations[0]?.kind).toBe('DATING');
    const generic = 'chats/' + conversations[0]!.id;
    expect((await b.request(generic)).status).toBe(404);
    expect((await b.request(generic + '/messages')).status).toBe(404);
    expect(await (await b.request('chats')).text()).not.toContain(conversations[0]!.id);
    expect(await f.db.outboxEvent.count({ where: { correlationId: messageId } })).toBe(0);
    const stored = await f.db.message.findUniqueOrThrow({ where: { id: messageId } });
    expect(Buffer.from(stored.ciphertext!).includes(message.text)).toBe(false);
    expect((await b.request(path + '/report', 'POST', { messageId, reason: 'other' })).status).toBe(
      200,
    );
    expect((await b.request(path + '/consent', 'PUT', { enabled: false })).status).toBe(200);
    expect((await a.request(path, 'POST', { ...message, clientId: randomUUIDv7() })).status).toBe(
      403,
    );
    expect((await a.request('dating/matches/unmatch', 'POST', { matchId })).status).toBe(200);
    expect((await b.request(path)).status).toBe(404);
  } finally {
    if (matchId) await f.db.datingMatch.deleteMany({ where: { id: matchId } });
    await f.close();
  }
}, 30000);

it('issues audio-room credentials only inside Dating and retires access after a block or withdrawal', async () => {
  const requests: string[] = [];
  const media = createServer((req, res) => {
    const method = req.url?.split('/').at(-1) ?? '';
    requests.push(method);
    req.resume();
    res.setHeader('Content-Type', 'application/json');
    res.end('{}');
  });
  media.listen(0, '127.0.0.1');
  await once(media, 'listening');
  const port = (media.address() as AddressInfo).port;
  vi.stubEnv('LIVEKIT_API_URL', `http://127.0.0.1:${port}`);
  vi.stubEnv('LIVEKIT_URL', `ws://127.0.0.1:${port}`);
  vi.stubEnv('LIVEKIT_API_KEY', 'synthetic-p18-test');
  vi.stubEnv('LIVEKIT_API_SECRET', 'synthetic-p18-test-key-for-loopback');
  const f = await datingFixture('matrouh');
  let roomId: string | undefined;
  try {
    const [host, guest, noPass] = await Promise.all([
      f.participant('woman'),
      f.participant('man'),
      f.participant('man'),
    ]);
    await f.db.ageAssuranceRecord.delete({ where: { userId: noPass.id } });
    const input = {
      clientId: randomUUIDv7(),
      title: 'Synthetic speed room',
      description: '',
      language: 'ar-EG',
    };
    expect(
      (await host.request('social-rooms', 'POST', { ...input, kind: 'SPEED_DATING' })).status,
    ).toBe(403);
    const creation = await host.request('dating/rooms', 'POST', input);
    expect(creation.status).toBe(200);
    roomId = (await creation.json()).data.id;
    const path = 'dating/rooms/' + roomId;
    expect((await host.request('social-rooms/' + roomId)).status).toBe(404);
    expect((await noPass.request(path + '/join', 'POST', {})).status).toBe(404);
    const joined = await guest.request(path + '/join', 'POST', {});
    const credentials = await joined.json();
    expect(joined.status, JSON.stringify(credentials.error ?? {})).toBe(200);
    expect(requests).toContain('CreateRoom');
    const encodedGrant = credentials.data.token.split('.')[1];
    const { video } = JSON.parse(Buffer.from(encodedGrant, 'base64url').toString('utf8'));
    expect(video).toMatchObject({
      room: 'room-' + roomId,
      roomJoin: true,
      canPublish: false,
      canPublishData: false,
    });
    expect(await (await guest.request('social-rooms')).text()).not.toContain(roomId!);
    expect((await guest.request(path + '/report', 'POST', { reason: 'unsafe' })).status).toBe(200);
    expect((await host.request('friendships/blocks/' + guest.id, 'POST', {})).status).toBe(200);
    expect((await guest.request(path + '/join', 'POST', {})).status).toBe(404);
    expect(
      (
        await f.db.socialRoomMember.findUnique({
          where: { roomId_userId: { roomId: roomId!, userId: guest.id } },
        })
      )?.leftAt,
    ).toBeInstanceOf(Date);
    expect((await host.request('dating/enrollment', 'PUT', { optedIn: false })).status).toBe(200);
    expect((await f.db.socialRoom.findUnique({ where: { id: roomId } }))?.endedAt).toBeInstanceOf(
      Date,
    );
  } finally {
    if (roomId) {
      await f.db.outboxEvent.deleteMany({ where: { aggregateId: roomId } });
      await f.db.socialRoom.deleteMany({ where: { id: roomId } });
    }
    await f.close();
    vi.unstubAllEnvs();
    media.close();
  }
}, 30000);

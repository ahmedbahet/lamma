import { createHash, randomBytes } from 'node:crypto';
import { AccessToken, TokenVerifier } from 'livekit-server-sdk';
import { expect, it } from 'vitest';
import { LiveKit, joinTokenSeconds } from './index';

const key = 'fixture';
const secret = randomBytes(32).toString('hex');
const media = new LiveKit({
  key,
  secret,
  apiUrl: 'http://127.0.0.1:7880',
  socketUrl: 'ws://127.0.0.1:7880',
});

it.each([
  ['listen', []],
  ['audio', ['microphone']],
  ['video', ['microphone', 'camera']],
] as const)('scopes a short-lived %s token to the subject and room', async (mode, sources) => {
  const { token } = await media.join('room-fixture', 'participant-fixture', mode);
  const verifier = new TokenVerifier(key, secret);
  expect(await verifier.verify(token)).toMatchObject({
    sub: 'participant-fixture',
    video: {
      room: 'room-fixture',
      roomJoin: true,
      canSubscribe: true,
      canPublish: sources.length > 0,
      canPublishSources: sources,
      canPublishData: false,
      canUpdateOwnMetadata: false,
    },
  });
  const claims = Buffer.from(token.split('.')[1] ?? '', 'base64url').toString();
  const { exp, nbf, video } = JSON.parse(claims);
  expect(exp - nbf).toBe(joinTokenSeconds);
  expect(video).not.toHaveProperty('roomAdmin');
  expect(video).not.toHaveProperty('roomRecord');
});

it('verifies the exact webhook body and refuses changes to signed bytes', async () => {
  const raw = Buffer.from('{"event":"participant_joined","id":"EV_fixture"}');
  const token = new AccessToken(key, secret, { ttl: 10 });
  token.sha256 = createHash('sha256').update(raw).digest('base64');
  const signature = await token.toJwt();
  await expect(media.receive(raw, signature)).resolves.toMatchObject({ id: 'EV_fixture' });
  await expect(media.receive(Buffer.concat([raw, Buffer.from('\n')]), signature)).rejects.toThrow();
});

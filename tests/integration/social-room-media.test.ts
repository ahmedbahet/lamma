import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { configuredLiveKit } from '../../apps/api/src/livekit/livekit.module';
import { roomMediaName } from '../../apps/api/src/social-rooms/social-rooms.repository';
import { events } from '../../packages/event-contracts/src';
import { fixture } from './profile-fixture';

function signal(socket: WebSocket, event: 'message' | 'close') {
  return new Promise<void>((resolve, reject) => {
    const abort = AbortSignal.timeout(8000);
    abort.addEventListener('abort', () => reject(Error('LiveKit signal timeout')), { once: true });
    socket.addEventListener(event, () => resolve(), { signal: abort, once: true });
    if (event === 'message') {
      socket.addEventListener('error', () => reject(Error('LiveKit signaling rejected')), {
        signal: abort,
        once: true,
      });
    }
  });
}

it('disconnects a banned participant and rejects the earlier token at the running LiveKit server', async () => {
  const f = await fixture();
  const [host, attendee] = await Promise.all([f.account(), f.account()]);
  let id: string | undefined;
  let socket: WebSocket | undefined;
  try {
    const creation = await host.request('social-rooms', 'POST', {
      clientId: randomUUIDv7(),
      kind: 'PUBLIC',
      title: 'Synthetic revocation room',
      description: '',
      language: 'ar-EG',
    });
    expect(creation.status).toBe(200);
    id = (await creation.json()).data.id as string;
    const path = 'social-rooms/' + id;
    expect((await host.request(path + '/join', 'POST', {})).status).toBe(200);
    const joined = await attendee.request(path + '/join', 'POST', {});
    expect(joined.status).toBe(200);
    const grant = (await joined.json()).data as { url: string; token: string };
    const handshake = new URL('/rtc', grant.url);
    handshake.searchParams.set('access_token', grant.token);
    socket = new WebSocket(handshake);
    await signal(socket, 'message');

    expect(
      (await attendee.request(path + '/actions', 'POST', { op: 'ban', userId: host.id })).status,
    ).toBe(403);
    const [ban] = await Promise.all([
      host.request(path + '/actions', 'POST', { op: 'ban', userId: attendee.id }),
      signal(socket, 'close'),
    ]);
    expect(ban.status).toBe(200);
    expect((await attendee.request(path + '/join', 'POST', {})).status).toBe(404);
    const validation = new URL('/rtc/validate', grant.url);
    validation.protocol = validation.protocol === 'wss:' ? 'https:' : 'http:';
    const replay = await fetch(validation, { headers: { authorization: 'Bearer ' + grant.token } });
    expect(replay.status).toBe(401);
    const rejectedSocket = new WebSocket(handshake);
    await expect(signal(rejectedSocket, 'message')).rejects.toThrow('LiveKit signaling rejected');
    expect(
      await f.db.socialRoomBan.findUnique({
        where: { roomId_userId: { roomId: id, userId: attendee.id } },
      }),
    ).toMatchObject({ revokedAt: expect.any(Date) });
  } finally {
    if (socket?.readyState === WebSocket.OPEN) socket.close();
    if (id) {
      await configuredLiveKit()?.close(roomMediaName(id));
      await f.db.outboxEvent.deleteMany({
        where: { aggregateId: id, eventType: events.mediaControlRequested },
      });
      await f.db.socialRoom.delete({ where: { id } });
    }
    await f.close();
  }
}, 20000);

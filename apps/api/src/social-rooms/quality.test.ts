import { randomUUIDv7 } from 'node:crypto';
import { channel } from 'node:diagnostics_channel';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, it, vi } from 'vitest';
import { liveRooms } from '../../../../packages/api-client/src/live';
import { RiskRepository } from '../auth/risk.repository';
import type { SessionService } from '../auth/session.service';
import { SocialRoomsController } from './social-rooms.module';

const config = vi.hoisted(() => ({ enabled: true }));
vi.mock('../livekit/livekit.module', () => ({
  configuredLiveKit: (key: string) => (key === 'voice_rooms' && config.enabled ? {} : null),
}));

it('accepts only bounded reports from an active authorized social room member', async () => {
  const actor = {
    id: randomUUIDv7(),
    state: 'ACTIVE',
    restrictedFeatures: [],
    profile: { birthDate: new Date('1990-01-01') },
  };
  const room = {
    id: randomUUIDv7(),
    owner: actor,
    ownerId: actor.id,
    kind: 'PUBLIC',
    endedAt: null as Date | null,
  };
  const member = { joinedAt: new Date(), leftAt: null as Date | null, role: { access: 'HOST' } };
  const block = vi.fn().mockResolvedValue(null);
  const db = {
    user: { findUnique: async () => actor },
    socialRoom: { findUnique: async () => room },
    socialRoomMember: { findUnique: async () => member },
    socialRoomBan: { findUnique: async () => null },
    userBlock: { findFirst: block },
  };
  const authenticate = vi.fn().mockResolvedValue({ id: randomUUIDv7(), userId: actor.id });
  const controller = new SocialRoomsController({
    repo: { db },
    authenticate,
  } as unknown as SessionService);
  const limit = vi
    .spyOn(RiskRepository.prototype, 'reserve')
    .mockResolvedValue({ id: randomUUIDv7() });
  const observed: unknown[] = [];
  const record = (message: unknown) => {
    observed.push(message);
  };
  const audio = channel('lamma.room_audio');
  const server = createServer(async (req, res) => {
    if (req.method === 'GET' && req.url?.split('?')[0] === '/api/v1/auth/bootstrap') {
      res.end(
        JSON.stringify({
          requestId: randomUUIDv7(),
          data: { authenticated: true, mock: true, csrf: 'fixture' },
        }),
      );
      return;
    }
    if (
      req.url !== '/api/v1/social-rooms/quality' ||
      req.method !== 'POST' ||
      req.headers['x-csrf-token'] !== 'fixture'
    ) {
      res.writeHead(403).end(JSON.stringify({ error: { code: 'UNEXPECTED_FIXTURE_REQUEST' } }));
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    await controller.quality(
      Object.assign(req, { body: JSON.parse(body), query: {}, params: {} }),
      res,
    );
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Missing fixture port');
  const base = 'http://127.0.0.1:' + address.port;
  const request = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => request(base + url, init));
  audio.subscribe(record);
  try {
    const input = { roomId: room.id, peakJitterMs: 25, lossBps: 125 };
    const send = () => liveRooms.quality(input);
    await expect(send()).resolves.toEqual({ ok: true });
    expect(limit).toHaveBeenCalledOnce();
    const timed = { ...input, participants: 2, rttMs: 50 };
    const countOnly = { roomId: room.id, participants: 1 };
    await expect(liveRooms.quality(timed)).resolves.toEqual({ ok: true });
    await expect(liveRooms.quality(countOnly)).resolves.toEqual({ ok: true });
    for (const extra of [
      { rttMs: 0 },
      { rttMs: 10001 },
      { rttMs: 1.5 },
      { mos: 4 },
      { participants: 0 },
      { participants: 113 },
      { participants: 2.5 },
      { lossBps: 10001 },
      { peakJitterMs: -1 },
      { lossBps: 0.5 },
      { peer: 'private-marker' },
    ]) {
      const response = await request(base + '/api/v1/social-rooms/quality', {
        method: 'POST',
        headers: { 'X-CSRF-Token': 'fixture' },
        body: JSON.stringify({ ...input, ...extra }),
      });
      expect(response.status).toBe(400);
    }
    authenticate.mockRejectedValueOnce(Error('DENIED'));
    await expect(send()).rejects.toThrow('DENIED');
    authenticate.mockResolvedValueOnce({ userId: null });
    await expect(send()).rejects.toThrow('DENIED');
    limit.mockRejectedValueOnce(Error('RATE_LIMITED'));
    await expect(send()).rejects.toThrow('RATE_LIMITED');
    block.mockResolvedValueOnce({ ownerId: 'blocked' });
    await expect(send()).rejects.toThrow('NOT_FOUND');
    member.leftAt = new Date();
    await expect(liveRooms.quality(countOnly)).rejects.toThrow('NOT_FOUND');
    await expect(send()).rejects.toThrow('NOT_FOUND');
    member.leftAt = null;
    room.endedAt = new Date();
    await expect(send()).rejects.toThrow('NOT_FOUND');
    room.endedAt = null;
    room.kind = 'SPEED_DATING';
    await expect(liveRooms.quality(timed)).rejects.toThrow('NOT_FOUND');
    await expect(liveRooms.quality(countOnly)).rejects.toThrow('NOT_FOUND');
    await expect(send()).rejects.toThrow('NOT_FOUND');
    room.kind = 'PUBLIC';
    config.enabled = false;
    await expect(send()).rejects.toThrow('NOT_FOUND');
    expect(observed).toEqual([
      { peakJitterMs: 25, lossBps: 125 },
      { peakJitterMs: 25, lossBps: 125, participants: 2, rttMs: 50 },
      { participants: 1 },
    ]);
  } finally {
    config.enabled = true;
    audio.unsubscribe(record);
    vi.unstubAllGlobals();
    limit.mockRestore();
    server.close();
    server.closeAllConnections();
  }
});

import { expect, it, vi } from 'vitest';
import { fixture } from './profile-fixture';

it('gates room and call routes independently for existing authenticated users', async () => {
  const f = await fixture();
  try {
    const actor = await f.account();
    vi.stubEnv('CALLS_ENABLED', 'false');
    vi.stubEnv('VOICE_ROOMS_ENABLED', 'true');
    expect((await actor.request('calls/incoming')).status).toBe(404);
    expect((await actor.request('social-rooms')).status).toBe(200);
    vi.stubEnv('CALLS_ENABLED', 'true');
    vi.stubEnv('VOICE_ROOMS_ENABLED', 'false');
    expect((await actor.request('calls/incoming')).status).toBe(200);
    expect((await actor.request('social-rooms')).status).toBe(404);
    const home = await actor.request('home');
    expect(home.status).toBe(200);
    expect((await home.json()).data.liveRooms).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    await f.close();
  }
});

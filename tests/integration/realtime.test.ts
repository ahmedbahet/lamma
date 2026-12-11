import { expect, it } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fixture } from './profile-fixture';
import { attach, userRoom } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';
export async function gatewayFixture() {
  const f = await fixture();
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Invalid address');
  const gateway = attach(server, f.db, process.env.REDIS_URL!);
  const url = 'http://127.0.0.1:' + address.port;
  return {
    ...f,
    io: gateway.io,
    url,
    async close() {
      await gateway.close();
      await f.close();
    },
  };
}
it('denies forged sessions and origins, ignores guessed rooms and disconnects on logout', async () => {
  const f = await gatewayFixture();
  try {
    const [a, b] = await Promise.all([f.account(), f.account()]);
    for (const bad of [
      () => connect(f.url, 'lamma=fake'),
      () => connect(f.url, a.cookie, 'https://invalid.example'),
    ]) {
      const rejected = bad();
      await new Promise((resolve) => rejected.once('connect_error', resolve));
      rejected.close();
    }
    const socket = connect(f.url, a.cookie);
    await new Promise<void>((resolve) => socket.once('connect', resolve));
    socket.emit('join', userRoom(b.id));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect([...f.io.sockets.sockets.get(socket.id!)!.rooms].sort()).toEqual(
      [socket.id, userRoom(a.id)].sort(),
    );
    const start = Date.now();
    const disconnected = new Promise((resolve) => socket.once('disconnect', resolve));
    expect((await a.request('auth/logout', 'POST', {})).ok).toBe(true);
    await disconnected;
    expect(Date.now() - start).toBeLessThan(5000);
  } finally {
    await f.close();
  }
}, 15000);

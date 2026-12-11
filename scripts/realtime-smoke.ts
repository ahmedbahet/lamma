// Run pnpm exec tsx scripts/realtime-smoke.ts with k6 on PATH and isolated loopback test services.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { database } from '../packages/database/src';
import { attach } from '../apps/realtime/src/gateway';
if (
  process.env.NODE_ENV === 'production' ||
  ![process.env.DATABASE_URL, process.env.REDIS_URL].every(
    (url) => url && new URL(url).hostname === '127.0.0.1',
  )
)
  throw Error('Local test services required');
const db = database();
const token = randomBytes(32).toString('base64url'),
  hash = createHash('sha256').update(token).digest('hex');
const { id } = await db.user.create({
  data: {
    state: 'ACTIVE',
    sessions: {
      create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 180000) },
    },
  },
});
const server = createServer().listen(0, '127.0.0.1');
const gateway = attach(server, db, process.env.REDIS_URL!);
let peak = 0;
const sample = setInterval(() => {
  peak = Math.max(peak, gateway.io.sockets.sockets.size);
}, 250);
try {
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Loopback unavailable');
  const child = spawn('k6', ['run', '--quiet', '--no-usage-report', 'tests/load/realtime.js'], {
    stdio: 'inherit',
    env: {
      NODE_ENV: 'test',
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      HOME: process.env.USERPROFILE,
      GATEWAY: 'ws://127.0.0.1:' + address.port,
      TEST_SESSION: token,
    },
  });
  const [code] = await once(child, 'exit');
  console.info('Peak authenticated sockets:', peak);
  if (code !== 0 || peak !== 2000) throw Error('Socket smoke failed');
} finally {
  clearInterval(sample);
  await gateway.close();
  await db.session.deleteMany({ where: { userId: id } });
  await db.user.delete({ where: { id } });
  await db.$disconnect();
}

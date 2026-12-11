import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { ports } from '../packages/config/src/index';
const windows = process.platform === 'win32';
const child = spawn(process.execPath, [process.env.npm_execpath!, 'dev'], {
  stdio: 'inherit',
  detached: !windows,
});
try {
  const pending = new Map(Object.entries(ports));
  const deadline = Date.now() + 150000;
  while (pending.size && Date.now() < deadline && child.exitCode === null) {
    await Promise.all(
      [...pending].map(async ([service, port]) => {
        try {
          const response = await fetch('http://127.0.0.1:' + port + '/health', {
            signal: AbortSignal.timeout(10000),
          });
          const body = (await response.json()) as { service: string; status: string };
          if (response.status === 200 && body.status === 'ok' && body.service === service) {
            pending.delete(service);
            console.log('Healthy', service);
          }
        } catch {
          /* A process may still be starting. */
        }
      }),
    );
    if (pending.size) await delay(1000);
  }
  if (pending.size) throw Error('Unhealthy: ' + [...pending.keys()].join(', '));
} finally {
  if (child.pid && child.exitCode === null) {
    if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
    else process.kill(-child.pid, 'SIGTERM');
  }
}

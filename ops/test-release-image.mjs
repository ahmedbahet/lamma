import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';

// Feed the test over stdin so it cannot become part of the release image.
if (process.argv[1] !== '-') {
  const [image, revision] = process.argv.slice(2);
  assert.match(revision ?? '', /^[0-9a-f]{40}$/);
  assert.match(image ?? '', /^[a-z0-9][a-z0-9._:/-]*$/);
  const [info] = JSON.parse(
    execFileSync('docker', ['image', 'inspect', image], { encoding: 'utf8' }),
  );
  assert.equal(info.Config.Labels['org.opencontainers.image.revision'], revision);
  assert.equal(info.Config.User, 'node');
  assert.deepEqual(info.Config.Cmd, ['pnpm', '--filter', '@lamma/web', 'start']);
  const name = 'lamma-check-' + randomUUID();
  console.log('Checking local release', info.Id, revision);
  execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '--init',
      '--name',
      name,
      '--pull=never',
      '--network=none',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--cpus=1',
      '--memory=640m',
      '-e',
      'VERIFICATION_PROVIDER=disabled',
      '-e',
      'PAYMENT_PROVIDER=disabled',
      '-e',
      'AGE_ASSURANCE_PROVIDER=disabled',
      '-e',
      'EMAIL_PROVIDER=disabled',
      '-e',
      'CALLS_ENABLED=false',
      '-e',
      'VOICE_ROOMS_ENABLED=false',
      '-e',
      'PAYMENTS_ENABLED=false',
      '-i',
      info.Id,
      'node',
      '--import',
      'tsx',
      '--input-type=module',
      '-',
    ],
    { input: readFileSync(new URL(import.meta.url)), stdio: ['pipe', 'inherit', 'inherit'] },
  );
} else {
  await smoke();
}

async function smoke() {
  assert.equal(process.cwd(), '/srv/lamma');
  assert.ok((process.getuid?.() ?? 0) > 0);
  assert.ok(
    Object.values(networkInterfaces())
      .flat()
      .every((address) => address?.internal),
  );
  const { environment, featureEnabled } = await import(
    new URL('file:///srv/lamma/packages/config/src/index.ts').href
  );
  assert.equal(process.env.NODE_ENV, 'production');

  assert.equal(existsSync('.env'), false);
  assert.equal(existsSync('.git'), false);
  assert.equal(existsSync('/var/run/docker.sock'), false);
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  const env = environment('web');
  for (const f of ['dating', 'payments', 'calls', 'voice_rooms'])
    assert.equal(featureEnabled(f, env), false);
  for (const k of [
    'EMAIL_PROVIDER',
    'PAYMENT_PROVIDER',
    'VERIFICATION_PROVIDER',
    'AGE_ASSURANCE_PROVIDER',
  ]) {
    assert.throws(
      () => environment('web', { ...process.env, [k]: 'mock' }),
      /Invalid service environment/,
    );
  }
  console.log(
    'PASS production non-root, four disabled flags, four mock refusals, ffmpeg and context exclusions',
  );
  /** @param {string} app @param {number} port */
  async function launch(app, port, refuse = false) {
    const child = spawn('pnpm', ['--filter', '@lamma/' + app, 'start'], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...(refuse ? { VERIFICATION_PROVIDER: 'mock' } : {}) },
    });
    let output = '';
    const capture = /** @param {import('node:buffer').Buffer} chunk */ (chunk) => {
      output = (output + chunk).slice(-3200);
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    try {
      for (let i = 0; i < 85; i++) {
        if (child.exitCode !== null) {
          if (
            refuse &&
            child.exitCode !== 0 &&
            output.includes('Invalid service environment: ' + app)
          ) {
            console.log('PASS ' + app + ' boot rejected mock');
            return;
          }
          throw Error(
            'Unexpected start exit ' +
              child.exitCode +
              ' ' +
              (output.match(/ERR_[A-Z_]+|EACCES|ENOENT|Invalid service environment/)?.[0] ?? ''),
          );
        }
        if (!refuse) {
          const response = await fetch('http://127.0.0.1:' + port + '/health', {
            signal: AbortSignal.timeout(4000),
          }).catch(() => null);
          if (response) {
            assert.equal(response.redirected, false);
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), { service: app, status: 'ok' });
            if (app === 'web') {
              const offline = await fetch('http://127.0.0.1:' + port + '/offline', {
                redirect: 'error',
                signal: AbortSignal.timeout(10000),
              });
              assert.equal(offline.status, 200);
              assert.equal(offline.headers.get('x-lamma-offline'), '1');
              const html = await offline.text();
              assert.match(html, /lang="ar-EG"/);
              assert.match(html, /lang="en"/);
              const sw = await fetch('http://127.0.0.1:' + port + '/sw.js', {
                redirect: 'error',
                signal: AbortSignal.timeout(10000),
              });
              assert.equal(sw.status, 200);
              assert.match(await sw.text(), /lamma-offline-v1/);
              console.log('PASS offline bilingual HTML marker and service worker response');
            }
            console.log('PASS ' + app + ' health');
            return;
          }
        }
        await delay(750);
      }
      throw Error('startup timed out');
    } catch (e) {
      console.error('Failed release check for', app);
      throw e;
    } finally {
      if (child.pid && child.exitCode === null) {
        // Preserve any failed assertion while still failing the test if cleanup fails.
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch (error) {
          if (!(error instanceof Error && 'code' in error && error.code === 'ESRCH')) {
            console.error('Could not stop the release check for', app);
            process.exitCode = 1;
          }
        }
        await delay(700);
      }
    }
  }
  await launch('auth-gateway', 4006, true);
  await launch('auth-gateway', 4006);
  await launch('web', 3000);
  await launch('admin', 3001);
}

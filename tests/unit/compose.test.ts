import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
it('binds each published port to loopback and isolates queue storage', () => {
  const compose = readFileSync('compose.yaml', 'utf8');
  const ports = [...compose.matchAll(/"([^"]*:\d+:\d+(?:\/udp)?)"/g)].map((m) => m[1]);
  expect(ports).toHaveLength(10);
  expect(ports.every((p) => p?.startsWith('127.0.0.1:'))).toBe(true);
  expect(compose).toContain('noeviction');
  expect(compose).toContain('mc mb --ignore-existing');
});

it('lets the container evaluate the retry counter and checks even an already exited initializer', () => {
  const compose = readFileSync('compose.yaml', 'utf8');
  expect(compose).toContain('"$$attempt" -lt 60');
  expect(compose).toContain('attempt=$$((attempt + 1))');
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  expect(workflow).toContain('docker compose ps -aq bucket-init');
  expect(workflow).toContain('docker wait "$bucket_id"');
});

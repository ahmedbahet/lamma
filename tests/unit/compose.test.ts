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

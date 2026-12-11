import { it, expect } from 'vitest';
import { issue, verify } from './delivery.service';
it('binds each grant to viewer, object, variant and deadline', () => {
  const { url, expires } = issue('test', 'viewer', 'asset', 'display');
  const q = Object.fromEntries(new URL(url, 'http://localhost').searchParams) as Parameters<
    typeof verify
  >[3];
  verify('test', 'viewer', 'asset', q, expires - 1);
  for (const [v, id, variant, time] of [
    ['other', 'asset', 'display', expires - 1],
    ['viewer', 'other', 'display', expires - 1],
    ['viewer', 'asset', 'profile', expires - 1],
    ['viewer', 'asset', 'display', expires],
  ] as const)
    expect(() => verify('test', v, id, { ...q, variant }, time)).toThrow();
});

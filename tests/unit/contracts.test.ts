import { it, expect } from 'vitest';
import { track } from '../../packages/analytics/src';
import { events, ping } from '../../packages/event-contracts/src';
import { log } from '../../packages/observability/src';
import { productionDefaults, environment } from '../../packages/config/src';
it('disallows accidental rollout and each mock in production', () => {
  expect(productionDefaults).toEqual({
    dating: false,
    payments: false,
    calls: false,
    voice_rooms: false,
  });
  const locked = {
    NODE_ENV: 'production',
    VERIFICATION_PROVIDER: 'disabled',
    PAYMENT_PROVIDER: 'disabled',
    AGE_ASSURANCE_PROVIDER: 'disabled',
    EMAIL_PROVIDER: 'disabled',
  };
  expect(environment('worker', locked).port).toBe(4003);
  for (const key of Object.keys(locked).slice(1))
    expect(() => environment('worker', { ...locked, [key]: 'mock' })).toThrow();
});
it('denies unstructured metadata and unsupported events', () => {
  const lines: string[] = [];
  log(
    'job_failed',
    { attempt: 2, token: 'sensitive', message: 'sensitive', nested: { phone: 'sensitive' } },
    (s) => lines.push(s),
  );
  expect(lines).toEqual(['{"code":"job_failed","attempt":2}']);
  const event = { eventType: events.pageViewed, page: 'home', message: 'private' } as const;
  expect(() => track(event, () => {})).toThrow();
  expect(ping.safeParse({ eventType: events.foundationPing }).success).toBe(false);
});

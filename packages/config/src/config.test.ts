import { it, expect } from 'vitest';
import { ports, environment, featureEnabled, liveKitConfig } from './index';
it('gives each process a distinct port and rejects bad input', () => {
  expect(new Set(Object.values(ports)).size).toBe(9);
  for (const env of [
    { API_PORT: '0' },
    { API_PORT: '65536' },
    { API_URL: 'bogus' },
    { NODE_ENV: 'production' },
    { EMAIL_PROVIDER: 'other' },
  ])
    expect(() => environment('api', env)).toThrow();
});

it('defaults local media on and gates calls and rooms independently', () => {
  const dev = { NODE_ENV: 'development' };
  expect(featureEnabled('calls', dev)).toBe(true);
  expect(featureEnabled('voice_rooms', dev)).toBe(true);
  const onlyRooms = environment('api', { ...dev, CALLS_ENABLED: 'false' });
  expect(featureEnabled('calls', onlyRooms)).toBe(false);
  expect(featureEnabled('voice_rooms', onlyRooms)).toBe(true);
  expect(liveKitConfig(onlyRooms)).toMatchObject({ socketUrl: 'ws://127.0.0.1:7880' });
  const off = environment('api', { ...dev, CALLS_ENABLED: 'false', VOICE_ROOMS_ENABLED: 'false' });
  expect(liveKitConfig(off)).toBeNull();
  expect(() => environment('api', { ...dev, CALLS_ENABLED: '1' })).toThrow();
});

it('keeps all four production gates off despite enabled development overrides', () => {
  const prod = environment('api', {
    NODE_ENV: 'production',
    CALLS_ENABLED: 'true',
    VOICE_ROOMS_ENABLED: 'true',
    VERIFICATION_PROVIDER: 'disabled',
    PAYMENT_PROVIDER: 'disabled',
    AGE_ASSURANCE_PROVIDER: 'disabled',
    EMAIL_PROVIDER: 'disabled',
  });
  for (const feature of ['calls', 'voice_rooms', 'dating', 'payments'] as const) {
    expect(featureEnabled(feature, prod)).toBe(false);
  }
  expect(liveKitConfig(prod)).toBeNull();
});

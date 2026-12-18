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
  const input = {
    NODE_ENV: 'production',
    CALLS_ENABLED: 'true',
    VOICE_ROOMS_ENABLED: 'true',
    PAYMENTS_ENABLED: 'true',
    VERIFICATION_PROVIDER: 'disabled',
    PAYMENT_PROVIDER: 'disabled',
    AGE_ASSURANCE_PROVIDER: 'disabled',
    EMAIL_PROVIDER: 'disabled',
  };
  const prod = environment('api', input);
  for (const feature of ['calls', 'voice_rooms', 'dating', 'payments'] as const) {
    expect(featureEnabled(feature, prod)).toBe(false);
  }
  expect(liveKitConfig(prod)).toBeNull();
  expect(() => environment('api', { ...input, PAYMENT_PROVIDER: 'mock' })).toThrow();
});

it('enables development payments only for the mock provider with the flag on', () => {
  const input = { NODE_ENV: 'development' };
  const dev = environment('api', input);
  expect(featureEnabled('payments', dev)).toBe(true);
  expect(featureEnabled('payments', { ...dev, PAYMENTS_ENABLED: 'false' })).toBe(false);
  expect(featureEnabled('payments', { ...dev, PAYMENT_PROVIDER: 'disabled' })).toBe(false);
  expect(() => environment('api', { ...input, PAYMENT_PROVIDER: 'paymob' })).toThrow();
  expect(() => environment('api', { ...input, PAYMENTS_ENABLED: '1' })).toThrow();
});

it('permits dating only with mock age assurance in development and test', () => {
  expect(featureEnabled('dating', { NODE_ENV: 'development' })).toBe(true);
  expect(featureEnabled('dating', { NODE_ENV: 'test', AGE_ASSURANCE_PROVIDER: 'mock' })).toBe(true);
  expect(featureEnabled('dating', { NODE_ENV: 'test', AGE_ASSURANCE_PROVIDER: 'disabled' })).toBe(
    false,
  );
  expect(featureEnabled('dating', { NODE_ENV: 'production', AGE_ASSURANCE_PROVIDER: 'mock' })).toBe(
    false,
  );
});

import { it, expect } from 'vitest';
import { ports, environment } from './index';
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

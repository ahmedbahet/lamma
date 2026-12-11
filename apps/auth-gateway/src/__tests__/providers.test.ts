import { it, expect, vi } from 'vitest';
import { MockProvider, DisabledSmsProvider } from '../providers';
it('will not start mock verification in production', () => {
  vi.stubEnv('NODE_ENV', 'production');
  try {
    expect(() => new MockProvider()).toThrow('disabled');
  } finally {
    vi.unstubAllEnvs();
  }
});
it('fails closed without SMS approval', async () => {
  await expect(new DisabledSmsProvider().send()).rejects.toThrow('unavailable');
});

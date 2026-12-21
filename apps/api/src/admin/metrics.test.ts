import { expect, it } from 'vitest';
import { dashboard } from './metrics.repository';
import type { Transaction } from '@lamma/database';
it('shows suppressed values separately from recorded zero', async () => {
  const tx = {
    $executeRaw: async () => 1,
    $queryRaw: async () => [{ metrics: { matches: null, interactions: 0 } }],
  } as unknown as Transaction;
  expect(await dashboard(tx)).toEqual([
    { key: 'matches', value: '—' },
    { key: 'interactions', value: 0 },
  ]);
});

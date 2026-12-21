import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { review } from './approvals.repository';
import type { Transaction } from '@lamma/database';
it('refuses self approval, permission changes by finance, and owner self promotion', async () => {
  const id = randomUUIDv7(),
    actor = { id, role: 'owner' };
  const tx = {
    $queryRaw: async () => [{ requester: id, role: 'owner', payload: { op: 'export' } }],
  } as unknown as Transaction;
  await expect(review(tx, actor, { id })).rejects.toThrow('DENIED');
  const proposal = { op: 'role' as const, target: id, role: 'owner' as const };
  await expect(review(tx, actor, { id, proposal })).rejects.toThrow('DENIED');
  await expect(
    review(tx, { id: randomUUIDv7(), role: 'finance' }, { id, proposal }),
  ).rejects.toThrow('DENIED');
});

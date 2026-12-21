import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { database, type Transaction } from '../../packages/database/src';
import { dashboard } from '../../apps/api/src/admin/metrics.repository';
import { privateChat } from '../admin/private-chat';
if (existsSync('.env')) process.loadEnvFile('.env');

async function totals(tx: Transaction) {
  const rows = await dashboard(tx);
  expect(
    rows.every(
      (r) => Object.keys(r).length === 2 && (typeof r.value === 'number' || r.value === '—'),
    ),
  ).toBe(true);
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
}

it('refreshes aggregate counts for synthetic accounts, a friendship and a reciprocal private chat', async () => {
  const db = database(),
    rollback = Error('ROLLBACK_FIXTURE');
  try {
    await db.$transaction(
      async (tx) => {
        // Keep changes to both the test users and the dashboard snapshot inside this transaction.
        const stale = () =>
          tx.$executeRaw`UPDATE staff_metrics SET computed_at=now()-interval '6 minutes' WHERE day=current_date`;
        await stale();
        const before = await totals(tx);
        const { members, marker, conversationId } = await privateChat(tx);
        await tx.friendship.create({ data: { lowId: members[0]!, highId: members[1]! } });
        expect(await totals(tx)).toEqual(before);
        await stale();
        const after = await totals(tx);
        for (const [key, delta] of Object.entries({
          newUsers: 2,
          activation: 2,
          friends: 1,
          chats: 1,
          interactions: 2,
        })) {
          expect(after[key], key).toBe(Number(before[key]) + delta);
        }
        expect(
          [marker, conversationId, ...members].some((value) =>
            JSON.stringify(after).includes(value),
          ),
        ).toBe(false);
        throw rollback;
      },
      { isolationLevel: 'RepeatableRead', timeout: 30000 },
    );
  } catch (err) {
    if (err !== rollback) throw err;
  } finally {
    await db.$disconnect();
  }
}, 60000);

import { channel } from 'node:diagnostics_channel';
import { expect, it, vi } from 'vitest';
import { finish } from './media/media.repository';
import { recoverMessages } from './messaging/recovery.repository';
import { acknowledge } from './messaging/actions.repository';
import { markMockReconciled, reconcileMockPayments, settlePayment } from './payments/settlement.repository';
import { expireStories, purgeStories } from '../../media-worker/src/stories';
import { Runtime } from '../../game-runtime/src/runtime';

vi.mock('./messaging/messaging.policy', () => ({
  context: async () => ({
    conversation: { nextSequence: 6 }, member: { joinedSequence: 1 }, blocked: new Set(['hidden']),
  }),
}));
vi.mock('./messaging/events', () => ({ chatChanged: async () => {} }));

async function observe(name: string, run: () => Promise<void>) {
  const values: unknown[] = [];
  const record = (value: unknown) => { values.push(value); };
  const source = channel(name);
  source.subscribe(record);
  try {
    await run();
    return values;
  } finally {
    source.unsubscribe(record);
  }
}

it('counts only newly validated uploads and reconciliation transitions', async () => {
  let count = 1;
  const model = { updateMany: async () => ({ count }), deleteMany: async () => ({}),
    findMany: async () => [{ observation: null }] };
  const db = { mediaAsset: model, mockPaymentEvent: model } as never;
  const values = await observe('lamma.business', async () => {
    await finish(db, 'private', 'png', 'private');
    await finish(db, 'private', null, 'private');
    await markMockReconciled(db, 'private');
    count = 0;
    await finish(db, 'private', 'png', 'private');
    await markMockReconciled(db, 'private');
    await expect(reconcileMockPayments(db)).rejects.toThrow('PAYMENT_RECONCILIATION_FAILED');
  });
  expect(values).toEqual(['upload_accepted', 'upload_rejected', 'mock_reconciled', 'mock_reconcile_failed']);
});

it('reports a refund only after commit, excluding replays and rollbacks', async () => {
  const event = { eventId: 'private', providerOrderId: 'private', transactionId: 'refund',
    originalTransactionId: 'original', currency: 'EGP', amount: 1, outcome: 'refund' } as const;
  let replay = false, rollback = false;
  const tx = {
    paymentAttempt: { findUnique: async () => ({ orderId: 'id' }),
      findUniqueOrThrow: async () => ({ transactionId: 'original' }) },
    order: { findUniqueOrThrow: async () => ({ paidAt: new Date(), currency: 'EGP', amount: 2,
      creditQuantity: 0 }), update: async () => ({}) },
    user: { findFirst: async () => null },
    $queryRaw: async () => [], $executeRaw: async () => 1,
    refund: { findMany: async () => replay ? [{ providerRefundId: 'refund', amount: 1 }] : [],
      create: async () => ({ id: 'private' }) },
  };
  const db = { $transaction: async (run: (value: typeof tx) => Promise<unknown>) => {
    const outcome = await run(tx);
    if (rollback) throw Error('rollback');
    return outcome;
  } } as never;
  expect(await observe('lamma.business', async () => {
    await settlePayment(db, 'mock', event);
    replay = true;
    await settlePayment(db, 'mock', event);
    replay = false;
    rollback = true;
    await expect(settlePayment(db, 'mock', event)).rejects.toThrow('rollback');
  })).toEqual(['refund_applied']);
});

it('uses inserted receipt count and detects discontinuities before visibility filtering', async () => {
  let sequences = [1, 2];
  const tx = {
    conversationMember: { findMany: async () => [] },
    message: { findMany: async () => sequences.map(sequence => ({ sequence, senderId: 'hidden' })) },
    messageReceipt: { createMany: async () => ({ count: 1 }) },
  } as never;
  const receipt = await acknowledge(tx, 'viewer', 'private', { messageIds: ['a', 'b'] });
  expect(receipt.delivered).toBe(1);
  expect(await observe('lamma.business', async () => {
    await recoverMessages(tx, 'viewer', 'private', { after: 0, limit: 4 });
    sequences = [1, 4];
    await recoverMessages(tx, 'viewer', 'private', { after: 0, limit: 4 });
    await recoverMessages(tx, 'viewer', 'private', { after: 0, limit: 4 }, 'dating');
  })).toEqual(['recovery_gap']);
});

it('derives gauges from game and retention jobs without publishing identifiers', async () => {
  const rows = [{ id: 'private1', phase: 'ROUND_ACTIVE' }, { id: 'private2', phase: 'MATCH_FINISHED' }];
  const db = { gameMatch: { findMany: async () => rows },
    story: { updateMany: async () => ({ count: 3 }), findMany: async () => [] },
    storyPublication: { deleteMany: async () => ({}) },
  } as never;
  const runtime = new Runtime(db, {} as never);
  for (const row of rows) runtime.owners.set(row.id, { token: 'private', fence: 1 });
  vi.spyOn(runtime, 'acquire').mockResolvedValue(false);
  expect(await observe('lamma.gauge', async () => {
    await runtime.scan();
    await expireStories(db);
    await purgeStories(db);
  })).toEqual([{ name: 'active_matches', value: 1 }, { name: 'story_expirations', value: 3 },
    { name: 'story_purge_due', value: 0 }]);
});

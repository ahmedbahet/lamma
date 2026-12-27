import { createHmac } from 'node:crypto';
import { WhatsAppCloudAdapter } from '../../auth-gateway/src/providers';
import { sectionRows } from './admin/sections.repository';
import { channel } from 'node:diagnostics_channel';
import { expect, it, vi } from 'vitest';
import { postWalletMovement } from './economy/wallet.repository';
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

it('reports only the observed wallet delta outcome for new movements, never balances or replays', async () => {
  const movement = {
    currency: 'EARNED_COINS', amount: -3, reason: 'PURCHASE',
    sourceEventId: 'private-source', idempotencyKey: 'private-key',
  } as const;
  const read = vi.fn().mockResolvedValueOnce({ balance: 7 }).mockResolvedValueOnce({ balance: 8 });
  const prior = vi.fn().mockResolvedValue(null);
  const create = vi.fn().mockResolvedValue(movement);
  const tx = {
    $executeRaw: async () => 0,
    $queryRaw: async () => [{ id: 'private-wallet', balance: 10 }],
    wallet: { findUnique: read },
    walletTransaction: { findUnique: prior, create },
    outboxEvent: { create: async () => ({}) },
  } as unknown as Parameters<typeof postWalletMovement>[0];
  const post = () => postWalletMovement(tx, 'private-owner', movement);
  expect(await observe('lamma.business', async () => {
    await post();
    await post();
    prior.mockResolvedValueOnce(movement);
    await post();
    await expect(postWalletMovement(tx, 'private-owner', { ...movement, amount: -11 }))
      .rejects.toThrow('INSUFFICIENT_COINS');
  })).toEqual(['wallet_delta_match', 'wallet_delta_mismatch']);
  expect(create).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledWith({ where: { id: 'private-wallet' }, select: { balance: true } });
});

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

it('measures only accepted provider messages carrying a usable signed timestamp', async () => {
  const provider = new WhatsAppCloudAdapter('synthetic', 'synthetic');
  const messages = ['1700000000', undefined, 'bad', '1800000000', '1700000001'].map((timestamp, i) => ({
    id: String(i), from: '12025550101', type: 'text', timestamp,
    text: { body: 'LAMMA LOGIN\n\nVerification: LM-' + 'a'.repeat(22) + '\n\nI requested this login myself.' },
  }));
  const raw = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', entry: [{
    changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'synthetic' }, messages } }],
  }] }));
  const signature = 'sha256=' + createHmac('sha256', 'synthetic').update(raw).digest('hex');
  const now = vi.spyOn(Date, 'now').mockReturnValue(1700000002500);
  try {
    expect(await observe('lamma.duration', async () => {
      expect(await provider.receive({ raw, signature }, async m => m.messageId !== '4')).toBe(4);
    })).toEqual([{ name: 'provider_delivery', ms: 2500 }]);
  } finally {
    now.mockRestore();
  }
});

it('keeps the overview total and emits zeroes for priorities absent from the snapshot', async () => {
  const model = { count: async () => 0 };
  const tx = {
    user: model, session: model, socialRoom: model, gameMatch: model, outboxEvent: model,
    moderationCase: { groupBy: vi.fn(async () => [
      { priority: 'IMMEDIATE', _count: { _all: 2 } }, { priority: 'LIVE', _count: { _all: 3 } },
    ]) },
  };
  const points = await observe('lamma.gauge', async () => {
    const rows = await sectionRows(tx as never, { id: 'private', role: 'analyst' }, 'overview', { section: 'overview' });
    expect(rows).toContainEqual({ key: 'cases', value: 5 });
  });
  expect(tx.moderationCase.groupBy).toHaveBeenCalledWith(expect.objectContaining({
    where: { state: { not: 'RESOLVED' } },
  }));
  expect(points).toHaveLength(6);
  expect(points).toContainEqual({ name: 'moderation_open_immediate', value: 2 });
  expect(points).toContainEqual({ name: 'moderation_open_appeal', value: 0 });
});

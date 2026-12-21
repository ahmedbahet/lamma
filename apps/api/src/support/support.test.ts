import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { supportCreate } from '@lamma/validation';
import { createTicket, ticketDetail } from './support.repository';

it('requires an order reference only for payment disputes', () => {
  const id = '00000000-0000-7000-8000-000000000001';
  const input = { requestId: id, subject: 'Synthetic', body: 'Synthetic', attachmentIds: [] };
  expect(supportCreate.safeParse({ ...input, category: 'PAYMENT_DISPUTE', orderId: null }).success).toBe(false);
  expect(supportCreate.safeParse({ ...input, category: 'PAYMENT_DISPUTE', orderId: id }).success).toBe(true);
  expect(supportCreate.safeParse({ ...input, category: 'ACCOUNT', orderId: id }).success).toBe(false);
});

it('rejects an order or attachment the requester does not own', async () => {
  const create = vi.fn();
  const tx = {
    $queryRaw: vi.fn(),
    supportTicket: { findUnique: vi.fn().mockResolvedValue(null), create },
    order: { findFirst: vi.fn().mockResolvedValue(null) },
    mediaAsset: { count: vi.fn().mockResolvedValue(0) },
  } as unknown as Transaction;
  const input = { requestId: 'request', subject: 'Synthetic', body: 'Synthetic' };
  await expect(createTicket(tx, 'owner', {
    ...input, category: 'PAYMENT_DISPUTE', orderId: 'foreign-order', attachmentIds: [],
  })).rejects.toThrow('NOT_FOUND');
  await expect(createTicket(tx, 'owner', {
    ...input, category: 'ACCOUNT', orderId: null, attachmentIds: ['foreign-asset'],
  })).rejects.toThrow('NOT_FOUND');
  expect(create).not.toHaveBeenCalled();
});

it('does not fetch messages without an owned ticket', async () => {
  const findMany = vi.fn();
  const tx = {
    supportTicket: { findFirst: vi.fn().mockResolvedValue(null) },
    supportTicketMessage: { findMany },
  } as unknown as Transaction;
  await expect(ticketDetail(tx, 'outsider', 'ticket')).rejects.toThrow('NOT_FOUND');
  expect(findMany).not.toHaveBeenCalled();
});

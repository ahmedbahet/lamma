import type { Transaction } from '@lamma/database';
import { mayUseFeature, ownsResource } from '@lamma/permissions';
import type { SupportCreate, SupportReply, SupportStaffReply } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';

const summary = { id: true, category: true, subject: true, status: true, createdAt: true } as const;
const messageFields = { id: true, body: true, attachmentIds: true, authorId: true, createdAt: true } as const;

async function checkAttachments(tx: Transaction, ownerId: string, ids: string[]) {
  if (!ids.length) return;
  const count = await tx.mediaAsset.count({
    where: { id: { in: ids }, ownerId, state: 'READY', video: false, voice: false,
      storyOnly: false, chatOnly: false, chatId: null },
  });
  if (count !== ids.length) throw Error('NOT_FOUND');
}

function sameReply(stored: { body: string; attachmentIds: string[] }, input: SupportReply) {
  return stored.body === input.body && stored.attachmentIds.length === input.attachmentIds.length &&
    stored.attachmentIds.every((id, index) => id === input.attachmentIds[index]);
}

export async function createTicket(tx: Transaction, ownerId: string, input: SupportCreate) {
  const { requestId, subject, category, orderId, attachmentIds, body } = input;
  const lock = 'support-ticket:' + ownerId + ':' + requestId;
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
  const previous = await tx.supportTicket.findUnique({
    where: { ownerId_requestId: { ownerId, requestId } },
    include: { messages: { where: { requestId }, take: 1 } },
  });
  if (previous) {
    const original = previous.messages[0];
    if (previous.subject !== subject || previous.category !== category || previous.orderId !== orderId ||
      !original || !sameReply(original, input)) throw Error('CONFLICT');
    return { id: previous.id };
  }
  if (orderId && !(await tx.order.findFirst({ where: { id: orderId, userId: ownerId }, select: { id: true } })))
    throw Error('NOT_FOUND');
  await checkAttachments(tx, ownerId, attachmentIds);
  return tx.supportTicket.create({
    data: { ownerId, requestId, subject, category, orderId, messages: {
      create: { authorId: ownerId, requestId, body, attachmentIds },
    } },
    select: { id: true },
  });
}

async function ownTicket(tx: Transaction, ownerId: string, id: string) {
  const row = await tx.supportTicket.findFirst({
    where: { id, ownerId }, select: { ...summary, ownerId: true, orderId: true },
  });
  if (!row || !ownsResource(ownerId, row.ownerId)) throw Error('NOT_FOUND');
  return row;
}

export async function listTickets(tx: Transaction, ownerId: string, cursor?: string) {
  const rows = await tx.supportTicket.findMany({
    where: { ownerId, id: cursor ? { lt: cursor } : undefined },
    orderBy: { id: 'desc' }, take: 26, select: summary,
  });
  return {
    items: rows.slice(0, 25).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}

export async function ticketDetail(tx: Transaction, ownerId: string, ticketId: string, cursor?: string) {
  return readTicket(tx, await ownTicket(tx, ownerId, ticketId), cursor);
}

async function readTicket(tx: Transaction, row: Awaited<ReturnType<typeof ownTicket>>, cursor?: string) {
  const { ownerId: account, createdAt, ...ticket } = row;
  const rows = await tx.supportTicketMessage.findMany({
    where: { ticketId: ticket.id, id: cursor ? { lt: cursor } : undefined },
    orderBy: { id: 'desc' }, take: 26, select: messageFields,
  });
  return {
    ...ticket, createdAt: createdAt.toISOString(),
    messages: rows.slice(0, 25).reverse().map(({ authorId, createdAt: posted, ...row }) =>
      ({ ...row, fromSupport: authorId !== account, createdAt: posted.toISOString() })),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}

async function assignedTicket(tx: Transaction, agentId: string, sessionId: string, ticketId: string) {
  const now = new Date();
  const [assignment, subject] = await Promise.all([
    tx.supportTicketAssignment.findFirst({
      where: {
        ticketId, sessionId, mfaAt: { lte: now, gte: new Date(+now - 600_000) },
        session: { userId: agentId, revokedAt: null, expiresAt: { gt: now } },
        ticket: { ownerId: { not: agentId } },
      },
      select: { ticketId: true },
    }),
    actor(tx, agentId),
  ]);
  if (!assignment || !mayUseFeature(subject, 'support')) throw Error('NOT_FOUND');
  await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${ticketId}::uuid FOR UPDATE`;
  const ticket = await tx.supportTicket.findUnique({
    where: { id: ticketId }, select: { ...summary, ownerId: true, orderId: true },
  });
  if (!ticket) throw Error('NOT_FOUND');
  return ticket;
}

export async function staffTicketDetail(
  tx: Transaction, agentId: string, sessionId: string, ticketId: string, cursor?: string,
) {
  const ticket = await assignedTicket(tx, agentId, sessionId, ticketId);
  await tx.auditLog.create({ data: { actorId: agentId, resourceId: ticketId, action: 'support.ticket.read' } });
  return readTicket(tx, ticket, cursor);
}

export async function authorizeTicketAttachment(
  tx: Transaction, userId: string, sessionId: string, ticketId: string, assetId: string, audit: boolean,
) {
  const owner = await tx.supportTicket.findFirst({
    where: { id: ticketId, ownerId: userId }, select: { ownerId: true },
  });
  const ticket = owner ?? await assignedTicket(tx, userId, sessionId, ticketId);
  const reference = await tx.supportTicketMessage.findFirst({
    where: { ticketId, attachmentIds: { has: assetId } }, select: { id: true },
  });
  if (!reference) throw Error('NOT_FOUND');
  await checkAttachments(tx, ticket.ownerId, [assetId]);
  if (!owner && audit) {
    await tx.auditLog.create({ data: { actorId: userId, resourceId: ticketId, action: 'support.attachment.read' } });
  }
}

export async function staffTicketReply(
  tx: Transaction, agentId: string, sessionId: string, ticketId: string, input: SupportStaffReply,
) {
  const ticket = await assignedTicket(tx, agentId, sessionId, ticketId);
  const { requestId, body, status } = input;
  const previous = await tx.supportTicketMessage.findUnique({ where: { ticketId_requestId: { ticketId, requestId } } });
  if (previous) {
    if (previous.authorId !== agentId || previous.body !== body || previous.nextStatus !== status)
      throw Error('CONFLICT');
    return { id: previous.id };
  }
  if (ticket.status === 'RESOLVED') throw Error('CONFLICT');
  const reply = await tx.supportTicketMessage.create({
    data: { ticketId, requestId, body, authorId: agentId, nextStatus: status },
    select: { id: true },
  });
  await tx.supportTicket.update({ where: { id: ticketId }, data: { status } });
  await tx.auditLog.create({ data: { actorId: agentId, resourceId: ticketId, action: 'support.ticket.reply' } });
  return reply;
}

export async function replyToTicket(tx: Transaction, ownerId: string, ticketId: string, input: SupportReply) {
  await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${ticketId}::uuid AND owner_id = ${ownerId}::uuid FOR UPDATE`;
  const ticket = await ownTicket(tx, ownerId, ticketId);
  const previous = await tx.supportTicketMessage.findUnique({
    where: { ticketId_requestId: { ticketId, requestId: input.requestId } },
  });
  if (previous) {
    if (previous.authorId !== ownerId || !sameReply(previous, input)) throw Error('CONFLICT');
    return { id: previous.id };
  }
  if (ticket.status === 'RESOLVED') throw Error('CONFLICT');
  await checkAttachments(tx, ownerId, input.attachmentIds);
  const reply = await tx.supportTicketMessage.create({
    data: { ...input, authorId: ownerId, ticketId }, select: { id: true },
  });
  if (ticket.status === 'WAITING_FOR_USER') {
    await tx.supportTicket.update({ where: { id: ticketId }, data: { status: 'IN_REVIEW' } });
  }
  return reply;
}

import { z } from 'zod';
import { operation } from './profiles';

const id = z.uuidv7();
const category = z.enum(['ACCOUNT', 'SAFETY', 'TECHNICAL', 'PAYMENT_DISPUTE', 'OTHER']);
const status = z.enum(['OPEN', 'IN_REVIEW', 'WAITING_FOR_USER', 'RESOLVED']);
const attachments = z.array(id).max(3).refine((ids) => new Set(ids).size === ids.length);
export const supportReply = z.strictObject({
  requestId: id, body: z.string().trim().min(1).max(3000), attachmentIds: attachments,
});
export const supportCreate = supportReply.extend({
  category, subject: z.string().trim().min(1).max(120), orderId: id.nullable(),
}).refine((input) => (input.category === 'PAYMENT_DISPUTE') === (input.orderId !== null));
export type SupportCreate = z.infer<typeof supportCreate>;
export type SupportReply = z.infer<typeof supportReply>;
export const supportStaffReply = supportReply.omit({ attachmentIds: true }).extend({
  status: z.enum(['IN_REVIEW', 'WAITING_FOR_USER', 'RESOLVED']),
});
export type SupportStaffReply = z.infer<typeof supportStaffReply>;
export const supportCursor = z.strictObject({ cursor: id.optional() });
export const supportCreated = z.strictObject({ id });
export const supportAttachmentLink = z.strictObject({
  url: z.string().startsWith('/api/v1/support/tickets/').refine((url) => url.includes('/attachments/')),
  expires: z.number().int(),
});
const ticket = z.strictObject({
  id, category, subject: z.string(), status, createdAt: z.iso.datetime(),
});
export const supportList = z.strictObject({
  items: z.array(ticket).max(25), nextCursor: id.nullable(),
});
export const supportDetail = ticket.extend({
  orderId: id.nullable(),
  messages: z.array(z.strictObject({
    id, body: z.string(), attachmentIds: attachments, fromSupport: z.boolean(), createdAt: z.iso.datetime(),
  })).max(25),
  nextCursor: id.nullable(),
});
const path = { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(id) };
const assetPath = { name: 'asset', in: 'path', required: true, schema: z.toJSONSchema(id) };
const cursor = { name: 'cursor', in: 'query', schema: z.toJSONSchema(id) };
export const supportPaths = {
  '/api/v1/support/tickets/{id}/attachments/{asset}/link': {
    get: { ...operation('supportAttachmentLink', supportAttachmentLink), parameters: [path, assetPath] },
  },
  '/api/v1/support/staff/tickets/{id}': {
    get: { ...operation('supportStaffDetail', supportDetail), parameters: [path, cursor] },
    post: { ...operation('supportStaffReply', supportCreated, supportStaffReply), parameters: [path] },
  },
  '/api/v1/support/tickets': {
    get: { ...operation('supportList', supportList), parameters: [cursor] },
    post: operation('supportCreate', supportCreated, supportCreate),
  },
  '/api/v1/support/tickets/{id}': {
    get: { ...operation('supportDetail', supportDetail), parameters: [path, cursor] },
    post: { ...operation('supportReply', supportCreated, supportReply), parameters: [path] },
  },
};

import { z } from 'zod';
import { operation } from './profiles';
import { deliveryLink } from './media';

const password = z.string().min(1).max(1024);
const policyKey = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,31}$/);
export const requestDataExport = z.strictObject({ password });
export const requestAccountDeletion = z.strictObject({ password, confirmed: z.literal(true) });
export const acceptPolicyVersion = z.strictObject({ document: policyKey, version: policyKey });
export const privacyRequestDone = z.strictObject({ ok: z.literal(true) });
export const dataExportView = z.strictObject({
  status: z.enum(['pending', 'ready']),
  expiresAt: z.iso.datetime(),
  snapshot: z.json().nullable(),
}).nullable();
export const sharedExport = z.strictObject({
  expiresAt: z.iso.datetime(),
  account: z.json(),
  messages: z.array(z.strictObject({
    conversation: z.number().int().positive(), createdAt: z.iso.datetime(),
    text: z.string().nullable(), attachment: deliveryLink.optional(),
  })),
  posts: z.array(z.strictObject({
    createdAt: z.iso.datetime(), text: z.string(), options: z.array(z.string()).optional(),
    attachment: deliveryLink.optional(),
  })),
  reactions: z.array(z.strictObject({
    kind: z.enum(['message', 'post', 'story']), reaction: z.string(),
    conversation: z.number().int().positive().optional(),
  })),
});
export const privacyRightsPaths = {
  '/api/v1/settings/privacy-rights/export/download': {
    post: operation('downloadSharedExport', sharedExport, z.strictObject({})),
  },
  '/api/v1/settings/privacy-rights/export': {
    get: operation('myDataExport', dataExportView),
    post: operation('requestDataExport', privacyRequestDone, requestDataExport),
  },
  '/api/v1/settings/privacy-rights/deletion': {
    post: operation('requestAccountDeletion', privacyRequestDone, requestAccountDeletion),
  },
  '/api/v1/settings/privacy-rights/deletion/{id}/expedite': {
    post: {
      ...operation('expediteAccountDeletion', privacyRequestDone, z.strictObject({})),
      parameters: [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(z.uuidv7()) }],
    },
  },
  '/api/v1/settings/privacy-rights/policy-acceptances': {
    post: operation('acceptPolicyVersion', privacyRequestDone, acceptPolicyVersion),
  },
};

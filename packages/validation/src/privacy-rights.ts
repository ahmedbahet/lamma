import { z } from 'zod';
import { operation } from './profiles';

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
export const privacyRightsPaths = {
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

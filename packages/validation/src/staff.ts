import { operation } from './profiles';
import { z as schema } from 'zod';
const blank = schema.strictObject({});
import { z } from 'zod';
export const staffChallenge = z.strictObject({
  challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
const field = z.string().min(1).max(4096);
export const staffLogin = staffChallenge.extend({
  code: z.string().regex(/^\d{6}$/),
  credential: z.strictObject({
    id: field,
    rawId: field,
    type: z.literal('public-key'),
    authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
    clientExtensionResults: z.object({}),
    response: z.strictObject({
      authenticatorData: field,
      clientDataJSON: field,
      signature: field,
      userHandle: field.optional(),
    }),
  }),
});
export const staffOk = z.strictObject({ ok: z.literal(true) });

export const staffNavigation = z.strictObject({ role: z.string(), sections: z.array(z.string()) });
export const staffPaths = {
  '/api/v1/admin/challenge': { post: operation('staffChallenge', staffChallenge, blank) },
  '/api/v1/admin/login': { post: operation('staffLogin', staffOk, staffLogin) },
  '/api/v1/admin/logout': { post: operation('staffLogout', staffOk, blank) },
  '/api/v1/admin/session': { post: operation('staffSession', staffNavigation, blank) },
};

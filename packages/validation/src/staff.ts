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

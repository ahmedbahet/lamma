import { question, questionImport } from './questions';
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
export const staffQuery = z.strictObject({
  section: z.string().min(1).max(32),
  search: z.string().trim().max(60).optional(),
  id: z.uuid().optional(),
  cursor: z.uuid().optional(),
});
export const staffRows = z
  .array(
    z.strictObject({
      key: z.string(),
      value: z.union([z.string(), z.number(), z.boolean()]),
      id: z.uuid().optional(),
      detail: z.string().optional(),
    }),
  )
  .max(150);
export type StaffQuery = z.infer<typeof staffQuery>;
export type StaffRows = z.infer<typeof staffRows>;
const target = z.uuidv7();
export const staffCommand = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('end'), id: target }),
  z.strictObject({ op: z.literal('approve'), id: target }),
  z.strictObject({
    op: z.literal('translate'),
    id: target,
    locale: z.enum(['ar-EG', 'en']),
    content: question,
  }),
  z.strictObject({ op: z.literal('import'), input: questionImport }),
  z.strictObject({ op: z.literal('refund'), id: target }),
  z.strictObject({ op: z.literal('feature'), id: target, active: z.boolean() }),
  z.strictObject({
    op: z.literal('flag'),
    key: z.string().regex(/^[a-z_]{2,50}$/),
    active: z.boolean(),
  }),
  z.strictObject({ op: z.literal('reconcile') }),
]);
export type StaffCommand = z.infer<typeof staffCommand>;
const proposal = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('export') }),
  z.strictObject({
    op: z.literal('adjust'),
    target: z.uuidv7(),
    amount: z
      .int()
      .min(-1000000)
      .max(1000000)
      .refine((n) => n !== 0),
  }),
  z.strictObject({
    op: z.literal('role'),
    target: z.uuidv7(),
    role: z.enum([
      'owner',
      'admin',
      'moderator',
      'games',
      'support',
      'finance',
      'analyst',
      'devops',
    ]),
  }),
]);
export const staffApproval = z.strictObject({ id: z.uuidv7(), proposal: proposal.optional() });
export type Approval = z.infer<typeof staffApproval>;
export const proposed = proposal;
export const staffPaths = {
  '/api/v1/admin/approval': { post: operation('staffApproval', staffRows, staffApproval) },
  '/api/v1/admin/section': { post: operation('staffSection', staffRows, staffQuery) },
  '/api/v1/admin/command': { post: operation('staffCommand', staffOk, staffCommand) },
  '/api/v1/admin/challenge': { post: operation('staffChallenge', staffChallenge, blank) },
  '/api/v1/admin/login': { post: operation('staffLogin', staffOk, staffLogin) },
  '/api/v1/admin/logout': { post: operation('staffLogout', staffOk, blank) },
  '/api/v1/admin/session': { post: operation('staffSession', staffNavigation, blank) },
};

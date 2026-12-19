import { z } from 'zod';
import { operation } from './profiles';

const id = z.uuidv7();
export const moderationMutation = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('triage'), requestId: id,
    priority: z.enum(['IMMEDIATE', 'SPECIALIST', 'LIVE', 'STANDARD', 'LOW']),
  }),
  z.strictObject({ op: z.literal('assign'), requestId: id }),
  z.strictObject({
    op: z.literal('resolve'), requestId: id,
    policyCode: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/),
    outcome: z.enum(['DISMISS', 'WARN', 'REMOVE_CONTENT', 'RESTRICT', 'SUSPEND', 'REMOVE_ACCOUNT', 'ESCALATE']),
  }),
]);
export type ModerationMutation = z.infer<typeof moderationMutation>;
export const moderationDone = z.strictObject({ ok: z.literal(true) });
export const moderationPaths = {
  '/api/v1/moderation/cases/{id}': {
    post: {
      ...operation('mutateModerationCase', moderationDone, moderationMutation),
      parameters: [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(id) }],
    },
  },
};

import { z } from 'zod';
import { operation } from './profiles';
import { reportReason } from './reporting';
import { authRequests } from './auth';

const id = z.uuidv7();
const outcome = z.enum(['DISMISS', 'WARN', 'REMOVE_CONTENT', 'RESTRICT', 'SUSPEND', 'REMOVE_ACCOUNT', 'ESCALATE', 'OVERTURN']);
const restrictableFeature = z.enum(['messages', 'calls', 'voice_rooms', 'games', 'stories', 'dating', 'media']);
export const moderationMutation = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('triage'), requestId: id,
    priority: z.enum(['IMMEDIATE', 'SPECIALIST', 'LIVE', 'STANDARD', 'LOW']),
  }),
  z.strictObject({ op: z.literal('assign'), requestId: id }),
  z.strictObject({
    op: z.literal('resolve'), requestId: id,
    policyCode: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/),
    outcome,
    features: z.array(restrictableFeature).min(1).max(restrictableFeature.options.length).optional(),
    expiresAt: z.iso.datetime().optional(),
  }).refine(({ outcome, features, expiresAt }) => outcome === 'RESTRICT'
    ? !!expiresAt && !!features && new Set(features).size === features.length
    : features === undefined && expiresAt === undefined, { path: ['features'] }),
]);
export type ModerationMutation = z.infer<typeof moderationMutation>;
export const moderationDone = z.strictObject({ ok: z.literal(true) });
export const moderationQueueQuery = z.strictObject({ cursor: id.optional() });
export const moderationQueueView = z.strictObject({
  items: z.array(z.strictObject({
    id, source: z.string(), createdAt: z.iso.datetime(),
    state: z.enum(['SUBMITTED', 'TRIAGED', 'UNDER_REVIEW', 'RESOLVED', 'APPEALED']),
    priority: z.enum(['IMMEDIATE', 'SPECIALIST', 'LIVE', 'STANDARD', 'LOW', 'APPEAL']),
  })).max(25),
  nextCursor: id.nullable(),
});
export const moderationEvidenceView = z.strictObject({
  source: z.string(), category: reportReason,
  evidence: z.array(z.strictObject({ subjectId: id })),
  signals: z.array(z.strictObject({ kind: z.string(), sampleSize: z.int().positive() })).max(10).optional(),
  advice: z.strictObject({
    languageContext: z.enum(['arabic', 'franco_arabic', 'mixed', 'undetermined']),
    requiresHumanReview: z.literal(true),
  }).optional(),
});
export const moderationAppealInput = z.strictObject({
  requestId: id, reason: z.string().trim().min(1).max(1000),
});
export const suspendedDecisionQuery = authRequests.login.extend({ cursor: id.optional() });
export const suspendedAppealInput = authRequests.login.extend({ appeal: moderationAppealInput });
export type ModerationAppealInput = z.infer<typeof moderationAppealInput>;
export const myModerationDecisionsView = z.strictObject({
  items: z.array(z.strictObject({
    id, outcome, policyCode: z.string(), appealed: z.boolean(), createdAt: z.iso.datetime(),
  })).max(25),
  nextCursor: id.nullable(),
});
const caseParameter = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(id) }];
export const moderationPaths = {
  '/api/v1/moderation/decisions/suspended': {
    post: operation('suspendedModerationDecisions', myModerationDecisionsView, suspendedDecisionQuery),
  },
  '/api/v1/moderation/decisions/{id}/suspended-appeal': {
    post: {
      ...operation('appealSuspendedModerationDecision', moderationDone, suspendedAppealInput),
      parameters: caseParameter,
    },
  },
  '/api/v1/moderation/decisions': {
    get: {
      ...operation('myModerationDecisions', myModerationDecisionsView),
      parameters: [{ name: 'cursor', in: 'query', schema: z.toJSONSchema(id) }],
    },
  },
  '/api/v1/moderation/decisions/{id}/appeal': {
    post: { ...operation('appealModerationDecision', moderationDone, moderationAppealInput), parameters: caseParameter },
  },
  '/api/v1/moderation/cases': {
    get: {
      ...operation('moderationQueue', moderationQueueView),
      parameters: [{ name: 'cursor', in: 'query', schema: z.toJSONSchema(id) }],
    },
  },
  '/api/v1/moderation/cases/{id}/evidence': {
    get: { ...operation('moderationEvidence', moderationEvidenceView), parameters: caseParameter },
  },
  '/api/v1/moderation/cases/{id}': {
    post: {
      ...operation('mutateModerationCase', moderationDone, moderationMutation),
      parameters: caseParameter,
    },
  },
};

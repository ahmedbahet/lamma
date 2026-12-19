import { isDeepStrictEqual } from 'node:util';
import type { Transaction } from '@lamma/database';
import type { ModerationMutation } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';
import { nextModerationState, requireModerationAccess } from './moderation-policy';

export async function mutateModerationCase(
  tx: Transaction, userId: string, sessionId: string, caseId: string, input: ModerationMutation,
) {
  const now = new Date();
  const [subject, session] = await Promise.all([
    actor(tx, userId),
    tx.session.findFirst({
      where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: now } },
      include: { moderationGrant: true },
    }),
  ]);
  const grant = session?.moderationGrant;
  const role = grant?.role;
  requireModerationAccess(
    subject,
    grant && (role === 'admin' || role === 'moderator') ? { role, mfaAt: grant.mfaAt } : null,
    !!session,
    caseId,
    now,
  );
  await tx.$queryRaw`SELECT id FROM moderation_cases WHERE id = ${caseId}::uuid FOR UPDATE`;
  const current = await tx.moderationCase.findUnique({
    where: { id: caseId },
    include: { assignment: true },
  });
  if (!current) throw Error('NOT_FOUND');
  const previous = await tx.moderationAuditLog.findUnique({
    where: { caseId_requestId: { caseId, requestId: input.requestId } },
  });
  if (previous) {
    if (previous.actorId !== userId || !isDeepStrictEqual(previous.request, input)) throw Error('CONFLICT');
    return { ok: true } as const;
  }

  if (input.op === 'resolve' && current.assignment?.moderatorId !== userId) throw Error('DENIED');
  const state = nextModerationState(current.state, input.op);
  const audit = await tx.moderationAuditLog.create({
    data: { caseId, actorId: userId, requestId: input.requestId, operation: input.op, request: input },
  });
  if (input.op === 'assign') {
    await tx.moderatorAssignment.upsert({
      where: { caseId },
      create: { caseId, moderatorId: userId, assignedAt: now },
      update: { moderatorId: userId, assignedAt: now },
    });
  }
  if (input.op === 'resolve') {
    await tx.moderationDecision.create({
      data: { id: audit.id, outcome: input.outcome, policyCode: input.policyCode },
    });
    if (input.outcome !== 'DISMISS') {
      await tx.enforcementAction.create({ data: { id: audit.id, action: input.outcome } });
    }
  }
  await tx.moderationCase.update({
    where: { id: caseId },
    data: { state, ...(input.op === 'triage' ? { priority: input.priority } : {}) },
  });
  return { ok: true } as const;
}

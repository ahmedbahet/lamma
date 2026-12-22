import { isDeepStrictEqual } from 'node:util';
import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '@lamma/database';
import { reportReason, type ModerationAppealInput, type ModerationMutation } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';
import { enforceAccount, overturnAccountPenalty } from '../auth/moderation-enforcement.repository';
import { removeModeratedMessage } from '../messaging/actions.repository';
import { endModeratedRoom } from '../social-rooms/social-rooms.repository';
import { nextModerationState, requireModerationAccess } from './moderation-policy';
import type { ModerationAssist } from './moderation-assist';

async function staffAccess(tx: Transaction, userId: string, sessionId: string, resourceId: string) {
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
    resourceId,
    now,
  );
  return now;
}

export async function moderationQueue(
  tx: Transaction, userId: string, sessionId: string, cursor?: string,
) {
  await staffAccess(tx, userId, sessionId, userId);
  const rows = await tx.moderationCase.findMany({
    where: {
      state: { not: 'RESOLVED' },
      OR: [{ assignment: null }, { assignment: { moderatorId: userId } }, { state: 'APPEALED' }],
      ...(cursor ? { id: { gt: cursor } } : {}),
    },
    orderBy: { id: 'asc' },
    take: 26,
    select: { id: true, state: true, priority: true, createdAt: true, report: { select: { source: true } } },
  });
  return {
    items: rows.slice(0, 25).map(({ report, createdAt, ...row }) =>
      ({ ...row, source: report.source, createdAt: createdAt.toISOString() })),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}

export async function moderationEvidence(
  tx: Transaction, userId: string, sessionId: string, caseId: string, assist?: ModerationAssist,
) {
  await staffAccess(tx, userId, sessionId, caseId);
  await tx.$queryRaw`SELECT id FROM moderation_cases WHERE id = ${caseId}::uuid FOR UPDATE`;
  const current = await tx.moderationCase.findFirst({
    where: { id: caseId, state: 'UNDER_REVIEW', assignment: { moderatorId: userId } },
    select: { report: { select: { id: true, source: true, reason: true, evidence: { select: { subjectId: true } } } } },
  });
  if (!current) throw Error('NOT_FOUND');
  await tx.moderationAuditLog.create({
    data: { caseId, actorId: userId, requestId: randomUUIDv7(), operation: 'evidence_read', request: {} },
  });
  const { source, reason, evidence } = current.report;
  const category = reportReason.safeParse(reason);
  const subjectId = await affectedAccount(tx, current.report.id);
  const signals = subjectId ? await tx.riskSignal.findMany({
    where: {
      observedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      OR: [{ subjectId }, { lowUserId: subjectId }, { highUserId: subjectId }],
    },
    orderBy: { observedAt: 'desc' }, take: 10, select: { kind: true, sampleSize: true },
  }) : [];
  let advice;
  if (assist && source === 'post' && evidence.length === 1) {
    const post = await tx.communityPost.findUnique({
      where: { id: evidence[0]!.subjectId }, select: { text: true, communityId: true, removedAt: true },
    });
    if (post && !post.removedAt && await tx.community.findFirst({
      where: { id: post.communityId, visibility: 'PUBLIC' }, select: { id: true },
    })) advice = await assist.suggest(post.text);
  }
  return {
    source, category: category.success ? category.data : 'other', evidence,
    ...(signals.length && { signals }), ...(advice && { advice }),
  };
}

async function affectedAccount(tx: Transaction, reportId: string) {
  const report = await tx.safetyReport.findUniqueOrThrow({
    where: { id: reportId }, select: { source: true, sourceKey: true, evidence: { select: { subjectId: true } } },
  });
  const id = report.evidence[0]?.subjectId;
  if (!id) return null;
  switch (report.source) {
    case 'profile':
    case 'account':
      return (await tx.user.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
    case 'message':
      return (await tx.message.findUnique({ where: { id }, select: { senderId: true } }))?.senderId ?? null;
    case 'story':
      return (await tx.story.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId ?? null;
    case 'photo':
      return (await tx.userPhoto.findUnique({ where: { assetId: id }, select: { ownerId: true } }))?.ownerId ?? null;
    case 'post':
      return (await tx.communityPost.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null;
    case 'room':
      return (await tx.socialRoom.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId ?? null;
    case 'game_submission':
    case 'game_visible':
      return affectedGameAccount(tx, report.source, report.sourceKey, id);
    default:
      return null;
  }
}

async function removeReportedContent(tx: Transaction, reportId: string, now: Date) {
  const report = await tx.safetyReport.findUniqueOrThrow({
    where: { id: reportId }, select: { source: true, evidence: { select: { subjectId: true } } },
  });
  const [evidence] = report.evidence;
  if (!evidence || report.evidence.length !== 1) throw Error('CONFLICT');
  const id = evidence.subjectId;
  if (report.source === 'story') {
    await tx.story.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: now } });
  } else if (report.source === 'post') {
    await tx.communityPost.updateMany({ where: { id, removedAt: null }, data: { removedAt: now } });
  } else if (report.source === 'photo') {
    await tx.mediaAsset.updateMany({
      where: { id, photo: { isNot: null }, state: { not: 'DELETED' } },
      data: { state: 'DELETED', purgedAt: null },
    });
    await tx.userPhoto.deleteMany({ where: { assetId: id } });
  } else if (report.source === 'message') {
    await removeModeratedMessage(tx, id, now);
  } else if (report.source === 'room') {
    await endModeratedRoom(tx, id, now);
  } else {
    throw Error('CONFLICT');
  }
}

export async function affectedGameAccount(
  tx: Transaction, source: 'game_submission' | 'game_visible', reportKey: string, roundId: string,
) {
  const select = { targetSeatId: true, targetAccountId: true } as const;
  const target = source === 'game_submission'
    ? await tx.gameSubmissionReport.findFirst({ where: { actionId: reportKey, roundId }, select })
    : await tx.visibleGameReport.findFirst({ where: { id: reportKey, roundId }, select });
  if (!target?.targetSeatId || !target.targetAccountId) return null;
  const round = await tx.gameRound.findUnique({ where: { id: roundId }, select: { matchId: true } });
  if (!round) return null;
  const match = await tx.gameMatch.findUnique({ where: { id: round.matchId }, select: { roomId: true } });
  if (!match) return null;
  const seat = await tx.gameRoomMember.findFirst({
    where: { id: target.targetSeatId, roomId: match.roomId, guestId: null, userId: target.targetAccountId },
    select: { userId: true },
  });
  if (!seat?.userId) return null;
  const account = await tx.user.findFirst({
    where: { id: seat.userId, state: { in: ['ACTIVE', 'RESTRICTED', 'SUSPENDED'] } },
    select: { id: true },
  });
  return account?.id ?? null;
}

export async function myModerationDecisions(tx: Transaction, userId: string, cursor?: string) {
  const rows = await tx.moderationDecision.findMany({
    where: {
      subjectUserId: userId,
      OR: [{ enforcement: { isNot: null } }, { outcome: 'OVERTURN' }],
      ...(cursor ? { id: { lt: cursor } } : {}),
    },
    orderBy: { id: 'desc' },
    take: 26,
    select: { id: true, outcome: true, policyCode: true, appeal: { select: { id: true } },
      audit: { select: { createdAt: true } } },
  });
  return {
    items: rows.slice(0, 25).map(({ audit, appeal, ...row }) => ({
      ...row, createdAt: audit.createdAt.toISOString(), appealed: !!appeal,
    })),
    nextCursor: rows.length > 25 ? rows[24]!.id : null,
  };
}

export async function appealModerationDecision(
  tx: Transaction, userId: string, decisionId: string, input: ModerationAppealInput,
) {
  const decision = await tx.moderationDecision.findFirst({
    where: { id: decisionId, subjectUserId: userId, enforcement: { isNot: null } },
    select: { audit: { select: { caseId: true } } },
  });
  if (!decision) throw Error('NOT_FOUND');
  const { caseId } = decision.audit;
  await tx.$queryRaw`SELECT id FROM moderation_cases WHERE id = ${caseId}::uuid FOR UPDATE`;
  const existing = await tx.appeal.findUnique({ where: { decisionId } });
  if (existing) {
    if (existing.requestId !== input.requestId || existing.reason !== input.reason ||
      existing.appellantId !== userId) throw Error('CONFLICT');
    return { ok: true } as const;
  }
  const current = await tx.moderationCase.findUniqueOrThrow({ where: { id: caseId } });
  const latest = await tx.moderationAuditLog.findFirst({
    where: { caseId, decision: { isNot: null } }, orderBy: { id: 'desc' }, select: { id: true },
  });
  if (latest?.id !== decisionId) throw Error('CONFLICT');
  const state = nextModerationState(current.state, 'appeal');
  await tx.appeal.create({ data: { decisionId, appellantId: userId, ...input } });
  await tx.moderationAuditLog.create({
    data: { caseId, actorId: userId, requestId: input.requestId, operation: 'appeal', request: { decisionId } },
  });
  await tx.moderationCase.update({ where: { id: caseId }, data: { state, priority: 'APPEAL' } });
  return { ok: true } as const;
}

export async function mutateModerationCase(
  tx: Transaction, userId: string, sessionId: string, caseId: string, input: ModerationMutation,
) {
  const now = await staffAccess(tx, userId, sessionId, caseId);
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
    if (current.state === 'APPEALED' && current.assignment?.moderatorId === userId) throw Error('DENIED');
    await tx.moderatorAssignment.upsert({
      where: { caseId },
      create: { caseId, moderatorId: userId, assignedAt: now },
      update: { moderatorId: userId, assignedAt: now },
    });
  }
  if (input.op === 'resolve') {
    let subjectUserId: string | null;
    if (input.outcome === 'OVERTURN') {
      const appealed = await tx.moderationDecision.findFirst({
        where: { audit: { caseId } }, orderBy: { id: 'desc' },
        select: { id: true, subjectUserId: true, appeal: { select: { appellantId: true } } },
      });
      if (!appealed?.subjectUserId || appealed.appeal?.appellantId !== appealed.subjectUserId ||
          appealed.subjectUserId === userId) throw Error('CONFLICT');
      subjectUserId = appealed.subjectUserId;
      await overturnAccountPenalty(tx, subjectUserId, appealed.id, now);
    } else {
      subjectUserId = input.outcome === 'DISMISS' ? null : await affectedAccount(tx, current.reportId);
    }
    if (input.outcome === 'RESTRICT' || input.outcome === 'SUSPEND' || input.outcome === 'REMOVE_ACCOUNT') {
      if (!subjectUserId || subjectUserId === userId) throw Error('DENIED');
      await enforceAccount(tx, subjectUserId, input.outcome, input.features ?? [], now,
        input.expiresAt ? new Date(input.expiresAt) : undefined);
    }
    if (input.outcome === 'REMOVE_CONTENT') await removeReportedContent(tx, current.reportId, now);
    await tx.moderationDecision.create({
      data: { id: audit.id, outcome: input.outcome, policyCode: input.policyCode, subjectUserId },
    });
    if (input.outcome !== 'DISMISS' && input.outcome !== 'OVERTURN') {
      await tx.enforcementAction.create({ data: { id: audit.id, action: input.outcome } });
    }
  }
  await tx.moderationCase.update({
    where: { id: caseId },
    data: { state, ...(input.op === 'triage' ? { priority: input.priority } : {}) },
  });
  if (input.op === 'triage') return { ok: true, triageMs: now.getTime() - current.createdAt.getTime() } as const;
  return { ok: true } as const;
}

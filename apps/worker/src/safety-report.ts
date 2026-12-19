import type { Transaction } from '@lamma/database';
import { safetyReportSource } from '@lamma/event-contracts';

export async function projectSafetyReport(tx: Transaction, payload: unknown) {
  const { source, sourceKey, reporterId, subjectId } = safetyReportSource.parse(payload);
  const reporter = await tx.user.findUnique({ where: { id: reporterId }, select: { id: true } });
  if (!reporter) return;
  let report: { reason: string } | null = null;
  if (source === 'message')
    report = await tx.messageReport.findFirst({ where: { id: sourceKey, reporterId, messageId: subjectId } });
  if (source === 'post')
    report = await tx.communityReport.findFirst({ where: { id: sourceKey, reporterId, postId: subjectId } });
  if (source === 'story' && sourceKey === subjectId + ':' + reporterId)
    report = await tx.storyReport.findUnique({ where: { storyId_reporterId: { storyId: subjectId, reporterId } } });
  if (source === 'room' && sourceKey === subjectId + ':' + reporterId)
    report = await tx.socialRoomReport.findUnique({ where: { roomId_reporterId: { roomId: subjectId, reporterId } } });
  if (source === 'profile' || source === 'account' || source === 'photo')
    report = await tx.directSafetyReport.findFirst({ where: { id: sourceKey, source, reporterId, subjectId } });
  if (source === 'game_submission')
    report = await tx.gameSubmissionReport.findFirst({ where: { actionId: sourceKey, reporterId, roundId: subjectId } });
  if (!report) return;
  await tx.safetyReport.createMany({
    data: [{ source, sourceKey, reporterId, reason: report.reason }], skipDuplicates: true,
  });
  const saved = await tx.safetyReport.findUniqueOrThrow({ where: { source_sourceKey: { source, sourceKey } } });
  await tx.reportEvidence.createMany({ data: [{ reportId: saved.id, subjectId }], skipDuplicates: true });
}

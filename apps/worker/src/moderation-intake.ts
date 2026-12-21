import type { database } from '@lamma/database';

type DB = ReturnType<typeof database>;

export function initialModerationPriority(source: string, reason: string) {
  if (['threats', 'suspected_underage', 'dangerous_behavior', 'prohibited_media'].includes(reason))
    return 'SPECIALIST' as const;
  if (source === 'room' && ['harassment', 'sexual_harassment', 'hate_or_abuse'].includes(reason))
    return 'LIVE' as const;
  if (reason === 'spam') return 'LOW' as const;
  return 'STANDARD' as const;
}

export async function intakeModerationCases(db: DB, reportId?: string) {
  const reports = await db.safetyReport.findMany({
    where: { id: reportId, moderationCase: null },
    select: { id: true, source: true, reason: true, createdAt: true },
    orderBy: { id: 'asc' },
    take: 25,
  });
  if (reports.length === 0) return;

  // Insert only reports that still exist. A concurrent worker can submit the same
  // batch without reopening cases or changing priorities already set by staff.
  await db.$transaction(async (tx) => {
    for (const report of reports) {
      const live = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM safety_reports WHERE id = ${report.id}::uuid FOR KEY SHARE
      `;
      if (live.length === 0) continue;
      await tx.moderationCase.createMany({
        data: [{
          reportId: report.id,
          priority: initialModerationPriority(report.source, report.reason),
          createdAt: report.createdAt,
        }],
        skipDuplicates: true,
      });
    }
  });
}

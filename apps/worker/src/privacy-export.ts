import type { database } from '@lamma/database';
import { log } from '@lamma/observability';

type DB = ReturnType<typeof database>;

export async function processPrivacyExport(db: DB, now = new Date(), forUserId: string | null = null) {
  return db.$transaction(async (tx) => {
    const [job] = await tx.$queryRaw<{ id: string; userId: string }[]>`
      SELECT id, user_id AS "userId" FROM data_export_requests
      WHERE snapshot IS NULL AND expires_at > ${now}
        AND (${forUserId}::uuid IS NULL OR user_id = ${forUserId}::uuid)
      ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
    `;
    if (!job) return false;
    const { userId } = job;
    const account = await tx.user.findFirst({
      where: { id: userId, state: { in: ['ACTIVE', 'RESTRICTED'] } },
      select: {
        profile: { select: {
          username: true, privateName: true, displayName: true, birthDate: true, bio: true,
          privacy: true, preferences: true,
        } },
        identities: { select: { kind: true, value: true, verifiedAt: true } },
        policyAcceptances: { select: { document: true, version: true, acceptedAt: true } },
      },
    });
    if (!account) {
      await tx.dataExportRequest.delete({ where: { id: job.id } });
      return true;
    }
    const interactions = await tx.userInteractionSettings.findUnique({ where: { userId } });
    const snapshot = JSON.parse(JSON.stringify({ version: 1, ...account, interactions }));
    await tx.dataExportRequest.update({ where: { id: job.id }, data: { snapshot } });
    return true;
  });
}

export function startPrivacyExports(db: DB) {
  let running: Promise<unknown> | undefined;
  const timer = setInterval(() => {
    running ??= (async () => {
      await db.$executeRaw`
        DELETE FROM data_export_requests WHERE id IN (
          SELECT id FROM data_export_requests WHERE expires_at <= NOW()
          ORDER BY expires_at LIMIT 50 FOR UPDATE SKIP LOCKED
        )
      `;
      for (let i = 0; i < 10 && await processPrivacyExport(db); i++) {
        // The claim and snapshot commit together, so a failed attempt remains retryable.
      }
    })().catch(() => log('worker_failed')).finally(() => { running = undefined; });
  }, 5000);
  return {
    async close() {
      clearInterval(timer);
      await running;
    },
  };
}

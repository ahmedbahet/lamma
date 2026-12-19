import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('requires a session-scoped MFA grant and records a staff resolution once', async () => {
  const f = await fixture();
  try {
    const [staff, reporter] = await Promise.all([f.account(), f.account()]);
    const report = await f.db.safetyReport.create({
      data: { reporterId: reporter.id, source: 'profile', sourceKey: randomUUIDv7(), reason: 'harassment' },
    });
    const moderationCase = await f.db.moderationCase.create({
      data: { reportId: report.id, priority: 'STANDARD' },
    });
    const session = await f.db.session.findFirstOrThrow({ where: { userId: staff.id } });
    const path = 'moderation/cases/' + moderationCase.id;
    const triage = { op: 'triage', priority: 'IMMEDIATE', requestId: randomUUIDv7() };
    expect((await staff.request(path, 'POST', triage)).status).toBe(403);
    await f.db.moderationReviewGrant.create({
      data: { sessionId: session.id, role: 'moderator', mfaAt: new Date() },
    });
    expect((await reporter.request(path, 'POST', triage)).status).toBe(403);
    expect((await staff.request(path, 'POST', triage)).status).toBe(200);
    expect((await staff.request(path, 'POST', { op: 'assign', requestId: randomUUIDv7() })).status).toBe(200);
    const resolve = { op: 'resolve', outcome: 'WARN', policyCode: 'HARASSMENT', requestId: randomUUIDv7() };
    const responses = await Promise.all([staff.request(path, 'POST', resolve), staff.request(path, 'POST', resolve)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await f.db.moderationCase.findUnique({ where: { id: moderationCase.id } })).toMatchObject({
      state: 'RESOLVED', priority: 'IMMEDIATE',
    });
    const audit = await f.db.moderationAuditLog.findUniqueOrThrow({
      where: { caseId_requestId: { caseId: moderationCase.id, requestId: resolve.requestId } },
      include: { decision: { include: { enforcement: true } } },
    });
    expect(audit.decision).toMatchObject({ policyCode: 'HARASSMENT', enforcement: { action: 'WARN' } });
  } finally {
    await f.close();
  }
}, 20000);

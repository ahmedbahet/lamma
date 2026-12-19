import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { events } from '../../packages/event-contracts/src';
import { projectSafetyReport } from '../../apps/worker/src/safety-report';
import { backfillSafetyReports } from '../../apps/worker/src/safety-backfill';
import { intakeModerationCases } from '../../apps/worker/src/moderation-intake';
import { fixture } from './profile-fixture';

it('authorizes profile reports and preserves idempotency and block privacy', async () => {
  const f = await fixture();
  const reporter = await f.account();
  const target = await f.account();
  const path = 'profiles/' + target.username + '/report';
  const input = { source: 'profile', requestId: randomUUIDv7(), reason: 'harassment' };
  try {
    expect((await reporter.request(path, 'POST', input)).status).toBe(200);
    expect((await reporter.request(path, 'POST', input)).status).toBe(200);
    expect((await reporter.request(path, 'POST', { ...input, source: 'account' })).status).toBe(409);
    expect(await f.db.directSafetyReport.count({ where: { reporterId: reporter.id } })).toBe(1);
    const outbox = await f.db.outboxEvent.findFirstOrThrow({
      where: { eventType: events.safetyReportSubmitted, aggregateId: reporter.id },
    });
    await f.db.$transaction((tx) => projectSafetyReport(tx, outbox.payload));
    expect(await f.db.safetyReport.count({ where: { reporterId: reporter.id, source: 'profile' } })).toBe(1);
    expect((await reporter.request('profiles/' + reporter.username + '/report', 'POST', input)).status).toBe(404);
    await f.db.userBlock.create({ data: { ownerId: target.id, targetId: reporter.id } });
    expect((await reporter.request(path, 'POST', { ...input, requestId: randomUUIDv7() })).status).toBe(404);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: reporter.id } });
    await f.close();
  }
}, 20000);

it('backfills an existing story report without deleting or duplicating it', async () => {
  const f = await fixture();
  const reporter = await f.account();
  const owner = await f.account();
  try {
    const response = await owner.request('stories', 'POST', {
      clientId: randomUUIDv7(), audience: 'EVERYONE', text: 'Synthetic story',
    });
    const { data: story } = await response.json();
    await f.db.storyReport.create({ data: { storyId: story.id, reporterId: reporter.id, reason: 'spam' } });
    await backfillSafetyReports(f.db, reporter.id);
    await backfillSafetyReports(f.db, reporter.id);
    expect(await f.db.storyReport.count({ where: { storyId: story.id, reporterId: reporter.id } })).toBe(1);
    const report = await f.db.safetyReport.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'story', sourceKey: story.id + ':' + reporter.id } },
      include: { evidence: true },
    });
    expect(report.evidence).toHaveLength(1);
    expect(report.evidence[0]?.subjectId).toBe(story.id);
    await Promise.all([intakeModerationCases(f.db, report.id), intakeModerationCases(f.db, report.id)]);
    expect(await f.db.moderationCase.findMany({ where: { reportId: report.id } })).toEqual([
      expect.objectContaining({ state: 'SUBMITTED', priority: 'LOW', createdAt: report.createdAt }),
    ]);
  } finally {
    await f.db.story.deleteMany({ where: { ownerId: owner.id } });
    await f.close();
  }
}, 30000);

it('accepts reports only for photos visible to the reporter', async () => {
  const f = await fixture();
  const reporter = await f.account();
  const target = await f.account();
  try {
    await f.db.userPrivacySettings.create({ data: {
      userId: target.id, audience: 'PUBLIC', fields: { gallery: 'PUBLIC' },
    } });
    const asset = await f.db.mediaAsset.create({ data: {
      ownerId: target.id, key: randomUUIDv7(), bytes: 1, state: 'READY',
    } });
    await f.db.userPhoto.create({ data: {
      assetId: asset.id, ownerId: target.id, slot: 1, audience: 'PUBLIC',
    } });
    const path = 'gallery/' + target.username + '/' + asset.id + '/report';
    expect((await reporter.request(path, 'POST', { requestId: randomUUIDv7(), reason: 'prohibited_media' })).status).toBe(200);
    await f.db.userPhoto.update({ where: { assetId: asset.id }, data: { audience: 'PRIVATE' } });
    expect((await reporter.request(path, 'POST', { requestId: randomUUIDv7(), reason: 'spam' })).status).toBe(404);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: reporter.id } });
    await f.close();
  }
}, 20000);

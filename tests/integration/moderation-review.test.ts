import { randomUUIDv7 } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
import { mayUseFeature } from '../../packages/permissions/src';
import { events } from '../../packages/event-contracts/src';
import { attach } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';

function waitForSocket(socket: ReturnType<typeof connect>, event: 'connect' | 'disconnect') {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(Error('Socket did not emit ' + event));
    }, 15000);
    function onEvent() {
      clearTimeout(timer);
      resolve();
    }
    socket.once(event, onEvent);
  });
}

it('requires a session-scoped MFA grant and records a staff resolution once', async () => {
  const f = await fixture();
  try {
    const [staff, reporter, affected] = await Promise.all([f.account(), f.account(), f.account()]);
    const report = await f.db.safetyReport.create({
      data: { reporterId: reporter.id, source: 'profile', sourceKey: randomUUIDv7(), reason: 'harassment' },
    });
    await f.db.reportEvidence.create({ data: { reportId: report.id, subjectId: affected.id } });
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
    const queue = await staff.request('moderation/cases');
    expect(queue.status).toBe(200);
    expect((await queue.json()).data.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: moderationCase.id, state: 'TRIAGED' }),
    ]));
    expect((await staff.request(path + '/evidence')).status).toBe(404);
    expect((await staff.request(path, 'POST', { op: 'assign', requestId: randomUUIDv7() })).status).toBe(200);
    const evidence = await staff.request(path + '/evidence');
    expect((await evidence.json()).data).toEqual({
      source: 'profile', category: 'harassment', evidence: [{ subjectId: affected.id }],
    });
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
    const appeal = { requestId: randomUUIDv7(), reason: 'Synthetic appeal' };
    const appealPath = 'moderation/decisions/' + audit.id + '/appeal';
    expect((await reporter.request(appealPath, 'POST', appeal)).status).toBe(404);
    const decisions = await affected.request('moderation/decisions');
    expect((await decisions.json()).data.items).toEqual([
      expect.objectContaining({ id: audit.id, outcome: 'WARN', appealed: false }),
    ]);
    const results = await Promise.all([affected.request(appealPath, 'POST', appeal), affected.request(appealPath, 'POST', appeal)]);
    expect(results.map((response) => response.status)).toEqual([200, 200]);
    expect(await f.db.appeal.count({ where: { decisionId: audit.id } })).toBe(1);
    expect(await f.db.moderationCase.findUnique({ where: { id: moderationCase.id } })).toMatchObject({
      state: 'APPEALED', priority: 'APPEAL',
    });
    expect((await staff.request(path, 'POST', { op: 'assign', requestId: randomUUIDv7() })).status).toBe(403);
  } finally {
    await f.close();
  }
}, 90000);

it('applies only specified features, detaches live calls and revokes sessions on suspension', async () => {
  const f = await fixture();
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as { port: number };
  const gateway = attach(server, f.db, process.env.REDIS_URL!);
  let socket: ReturnType<typeof connect> | undefined;
  let roomId: string | undefined;
  try {
    const [staff, reporter, affected] = await Promise.all([f.account(), f.account(), f.account()]);
    socket = connect('http://127.0.0.1:' + port, affected.cookie);
    await waitForSocket(socket, 'connect');
    const room = await f.db.socialRoom.create({
      data: {
        ownerId: reporter.id, createdById: reporter.id, clientId: randomUUIDv7(),
        kind: 'PUBLIC', title: 'Synthetic moderation room', description: '', language: 'en',
        members: { create: { userId: affected.id, joinedAt: new Date() } },
      },
    });
    roomId = room.id;
    const session = await f.db.session.findFirstOrThrow({ where: { userId: staff.id } });
    await f.db.moderationReviewGrant.create({
      data: { sessionId: session.id, role: 'moderator', mfaAt: new Date() },
    });
    const call = await f.db.call.create({
      data: {
        initiatorId: affected.id, clientId: randomUUIDv7(), mode: 'AUDIO', state: 'ACTIVE',
        connectedAt: new Date(), ringUntil: new Date(Date.now() + 30000),
        participants: { create: [
          { userId: affected.id, position: 0, state: 'ACCEPTED' },
          { userId: reporter.id, position: 1, state: 'ACCEPTED' },
        ] },
      },
    });
    async function casePath() {
      const report = await f.db.safetyReport.create({
        data: { reporterId: reporter.id, source: 'profile', sourceKey: randomUUIDv7(), reason: 'harassment' },
      });
      await f.db.reportEvidence.create({ data: { reportId: report.id, subjectId: affected.id } });
      const row = await f.db.moderationCase.create({
        data: {
          reportId: report.id, priority: 'STANDARD', state: 'UNDER_REVIEW',
          assignment: { create: { moderatorId: staff.id } },
        },
      });
      return 'moderation/cases/' + row.id;
    }
    const restriction = { op: 'resolve', outcome: 'RESTRICT', policyCode: 'HARASSMENT', requestId: randomUUIDv7() };
    const path = await casePath();
    expect((await staff.request(path, 'POST', restriction)).status).toBe(400);
    const input = { ...restriction, features: ['calls'] };
    expect((await staff.request(path, 'POST', input)).status).toBe(200);
    expect((await staff.request(path, 'POST', input)).status).toBe(200);
    const account = await f.db.user.findUniqueOrThrow({ where: { id: affected.id } });
    expect(mayUseFeature(account, 'calls')).toBe(false);
    expect(mayUseFeature(account, 'games')).toBe(true);
    expect(await f.db.call.findUnique({ where: { id: call.id } })).toMatchObject({ state: 'ENDED' });
    expect(await f.db.outboxEvent.count({
      where: { aggregateId: call.id, eventType: events.mediaControlRequested },
    })).toBe(1);
    expect(socket.connected).toBe(true);
    const disconnected = waitForSocket(socket, 'disconnect');
    const suspend = { op: 'resolve', outcome: 'SUSPEND', policyCode: 'HARASSMENT', requestId: randomUUIDv7() };
    expect((await staff.request(await casePath(), 'POST', suspend)).status).toBe(200);
    await disconnected;
    expect(await f.db.session.count({ where: { userId: affected.id, revokedAt: null } })).toBe(0);
    expect((await affected.request('moderation/decisions')).status).toBe(403);
    expect(await f.db.socialRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId: affected.id } },
    })).toMatchObject({ leftAt: expect.any(Date) });
    expect(await f.db.outboxEvent.findFirst({
      where: { aggregateId: roomId, eventType: events.mediaControlRequested },
    })).toMatchObject({ payload: { op: 'remove', room: 'room-' + roomId, identity: affected.id } });
  } finally {
    socket?.disconnect();
    await gateway.close();
    if (roomId) {
      await f.db.outboxEvent.deleteMany({ where: { aggregateId: roomId } });
      await f.db.socialRoom.delete({ where: { id: roomId } });
    }
    await f.close();
  }
}, 90000);

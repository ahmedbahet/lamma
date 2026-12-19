import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
import { events } from '../../packages/event-contracts/src';
import { projectSafetyReport } from '../../apps/worker/src/safety-report';

it('records private insights, accepts one vote and enforces chat permissions for replies', async () => {
  const f = await fixture();
  const owner = await f.account();
  const viewer = await f.account();
  const { data: story } = await (
    await owner.request('stories', 'POST', {
      clientId: randomUUIDv7(),
      audience: 'EVERYONE',
      text: 'Synthetic story',
      poll: { question: 'Ready?', options: ['Yes', 'No'] },
    })
  ).json();
  const path = 'stories/' + story.id;
  const action = (input: object) => viewer.request(path + '/actions', 'POST', input);
  const reply = { op: 'reply', clientId: randomUUIDv7(), text: 'Synthetic private reply' };
  const pair = [owner.id, viewer.id].sort();
  try {
    expect((await action(reply)).status).toBe(403);
    expect((await viewer.request(path + '/insights')).status).toBe(404);
    await f.db.friendship.create({ data: { lowId: pair[0]!, highId: pair[1]! } });
    expect((await action({ op: 'view' })).status).toBe(200);
    expect((await action({ op: 'view' })).status).toBe(200);
    expect((await action({ op: 'react', emoji: '🔥' })).status).toBe(200);
    expect((await action({ op: 'vote', choice: 0 })).status).toBe(200);
    expect((await action({ op: 'vote', choice: 1 })).status).toBe(200);
    expect((await action({ op: 'report', reason: 'privacy_violation' })).status).toBe(200);
    expect((await action({ op: 'report', reason: 'other' })).status).toBe(200);
    const { data } = await (await action(reply)).json();
    expect(data.chatId).toBeTruthy();
    expect((await action(reply)).status).toBe(200);
    const { data: messages } = await (
      await owner.request('chats/' + data.chatId + '/messages')
    ).json();
    expect(messages.items).toHaveLength(1);
    expect(messages.items[0]).toMatchObject({ text: reply.text, interactive: 'storyReply' });
    const { data: insights } = await (await owner.request(path + '/insights')).json();
    expect(insights).toMatchObject({
      views: 1,
      reactions: [{ emoji: '🔥', count: 1 }],
      votes: [
        { option: 'Yes', count: 1 },
        { option: 'No', count: 0 },
      ],
    });
    expect(await f.db.storyReport.count({ where: { storyId: story.id } })).toBe(1);
    expect((await f.db.storyReport.findFirstOrThrow({ where: { storyId: story.id } })).reason).toBe(
      'privacy_violation',
    );
    const pending = await f.db.outboxEvent.findFirstOrThrow({
      where: { eventType: events.safetyReportSubmitted, aggregateId: viewer.id },
    });
    await f.db.$transaction((tx) => projectSafetyReport(tx, pending.payload));
    await f.db.$transaction((tx) => projectSafetyReport(tx, pending.payload));
    const safetyReport = await f.db.safetyReport.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'story', sourceKey: story.id + ':' + viewer.id } },
      include: { evidence: true },
    });
    expect(safetyReport).toMatchObject({
      reporterId: viewer.id,
      reason: 'privacy_violation',
      evidence: [{ subjectId: story.id }],
    });
    await f.db.userBlock.create({ data: { ownerId: owner.id, targetId: viewer.id } });
    expect((await action(reply)).status).toBe(404);
    const { data: blockedInsights } = await (await owner.request(path + '/insights')).json();
    expect(blockedInsights.viewers).toEqual([]);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: viewer.id } });
    await f.db.conversation.deleteMany({ where: { creatorId: viewer.id } });
    await f.db.story.deleteMany({ where: { ownerId: owner.id } });
    await f.close();
  }
}, 20000);

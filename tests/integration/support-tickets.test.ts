import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
import { storage } from '../../packages/config/src/storage';

it('deduplicates ticket and reply requests and hides messages and attachments from another account', async () => {
  const f = await fixture();
  let ownedTicketId: string | undefined;
  let attachmentKey: string | undefined;
  try {
    const [owner, outsider] = await Promise.all([f.account(), f.account()]);
    const asset = await f.db.mediaAsset.create({
      data: { ownerId: owner.id, key: randomUUIDv7(), bytes: 1, state: 'READY' },
    });
    attachmentKey = 'media/' + asset.id + '/display.webp';
    const syntheticImage = Buffer.from('RIFF1234WEBP');
    await storage().put(attachmentKey, syntheticImage);
    const input = { requestId: randomUUIDv7(), category: 'TECHNICAL', subject: 'Synthetic issue',
      body: 'Synthetic details', attachmentIds: [asset.id], orderId: null };
    const path = 'support/tickets';
    expect((await outsider.request(path, 'POST', input)).status).toBe(404);
    expect((await owner.request(path, 'POST', { ...input, category: 'PAYMENT_DISPUTE', orderId: randomUUIDv7() })).status).toBe(404);
    const responses = await Promise.all([owner.request(path, 'POST', input), owner.request(path, 'POST', input)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const [first, second] = await Promise.all(responses.map((response) => response.json()));
    expect(first.data).toEqual(second.data);
    ownedTicketId = first.data.id;
    const url = path + '/' + first.data.id;
    expect((await outsider.request(url)).status).toBe(404);
    const reply = { requestId: randomUUIDv7(), body: 'Synthetic reply', attachmentIds: [] };
    expect((await outsider.request(url, 'POST', reply)).status).toBe(404);
    const replies = await Promise.all([owner.request(url, 'POST', reply), owner.request(url, 'POST', reply)]);
    expect(replies.map((response) => response.status)).toEqual([200, 200]);
    const detail = await (await owner.request(url)).json();
    expect(detail.data.status).toBe('OPEN');
    expect(detail.data.messages).toEqual([
      expect.objectContaining({ body: input.body, attachmentIds: [asset.id] }),
      expect.objectContaining({ body: reply.body, attachmentIds: [] }),
    ]);
    const staffPath = 'support/staff/tickets/' + first.data.id;
    const linkPath = url + '/attachments/' + asset.id + '/link';
    expect((await owner.request(linkPath)).status).toBe(200);
    expect((await outsider.request(linkPath)).status).toBe(404);
    expect((await outsider.request(staffPath)).status).toBe(404);
    const session = await f.db.session.findFirstOrThrow({ where: { userId: outsider.id } });
    await f.db.supportTicketAssignment.create({
      data: { ticketId: first.data.id, sessionId: session.id, mfaAt: new Date() },
    });
    expect((await outsider.request(staffPath)).status).toBe(200);
    const staffLink = await outsider.request(linkPath);
    expect(staffLink.status).toBe(200);
    const contentPath = (await staffLink.json()).data.url.replace(/^\/api\/v1\//, '');
    const content = await outsider.request(contentPath);
    expect(content.status).toBe(200);
    expect(Buffer.from(await content.arrayBuffer())).toEqual(syntheticImage);
    await f.db.supportTicketAssignment.delete({
      where: { ticketId_sessionId: { ticketId: first.data.id, sessionId: session.id } },
    });
    expect((await outsider.request(contentPath)).status).toBe(404);
    await f.db.supportTicketAssignment.create({
      data: { ticketId: first.data.id, sessionId: session.id, mfaAt: new Date() },
    });
    const answer = { requestId: randomUUIDv7(), body: 'Synthetic staff reply', status: 'WAITING_FOR_USER' };
    const answers = await Promise.all([outsider.request(staffPath, 'POST', answer), outsider.request(staffPath, 'POST', answer)]);
    expect(answers.map((response) => response.status)).toEqual([200, 200]);
    const updated = await (await owner.request(url)).json();
    expect(updated.data.status).toBe('WAITING_FOR_USER');
    expect(updated.data.messages.at(-1)).toMatchObject({ body: answer.body, fromSupport: true });
    const audit = await f.db.auditLog.findMany({ where: { resourceId: first.data.id } });
    expect(audit.map((event) => event.action).sort()).toEqual([
      'support.attachment.read', 'support.ticket.read', 'support.ticket.reply',
    ]);
  } finally {
    if (attachmentKey) await storage().remove(attachmentKey);
    if (ownedTicketId) await f.db.auditLog.deleteMany({
      where: { resourceId: ownedTicketId, action: { startsWith: 'support.' } },
    });
    await f.close();
  }
}, 90000);

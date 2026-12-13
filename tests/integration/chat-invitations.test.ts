import { randomBytes, randomUUIDv7, createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { catalog } from './game-fixture';
import { fixture } from './profile-fixture';

it('joins a room from permitted chat history without exposing a room code', async () => {
  const f = await fixture();
  const game = await catalog(f.db);
  let chatId: string | undefined;
  try {
    const [host, guest, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
    await f.db.friendship.create({ data: pair(host.id, guest.id) });
    const chat = await host.request('chats/direct', 'POST', { userId: guest.id });
    expect(chat.status).toBe(200);
    chatId = (await chat.json()).data.id;
    const endpoint = 'chats/' + chatId + '/messages';
    const config = await f.db.gameConfig.create({
      data: {
        versionId: game.version.id,
        settings: {
          limit: 2,
          rounds: 1,
          timerMs: 6000,
          categories: [],
          difficulty: 'easy',
          chat: false,
          spectators: false,
        },
      },
    });
    const room = await f.db.gameRoom.create({
      data: {
        creatorId: host.id,
        configId: config.id,
        requestId: randomUUIDv7(),
        kind: 'PRIVATE_CASUAL',
      },
    });
    await f.db.gameRoomMember.create({ data: { roomId: room.id, userId: host.id, host: true } });
    const code = randomBytes(24).toString('base64url');
    const invite = await f.db.gameInvite.create({
      data: {
        roomId: room.id,
        expiresAt: new Date(Date.now() + 60000),
        codeHash: createHash('sha256').update(code).digest('hex'),
      },
    });
    const send = { clientId: randomUUIDv7(), inviteRoomId: room.id };
    expect((await guest.request(endpoint, 'POST', send)).status).toBe(404);
    const sent = await host.request(endpoint, 'POST', send);
    expect(sent.status).toBe(200);
    const messageId = (await sent.json()).data.id;
    const history = await (await guest.request(endpoint)).text();
    expect(JSON.parse(history).data.items[0].interactive).toBe('gameInvitation');
    expect(history).not.toContain(code);
    expect(history).not.toContain(invite.id);
    const join = endpoint + '/' + messageId + '/join';
    expect((await outsider.request(join, 'POST', {})).status).toBe(404);
    expect((await guest.request('rooms/' + room.id, 'POST', { op: 'join' })).status).toBe(404);
    const joined = await guest.request(join, 'POST', {});
    expect(joined.status).toBe(200);
    expect((await joined.json()).data).toEqual({ roomId: room.id });
    expect((await host.request('rooms/' + room.id, 'POST', { op: 'revoke' })).status).toBe(200);
    expect((await guest.request(join, 'POST', {})).status).toBe(404);
    await guest.request('friendships/blocks/' + host.id, 'POST', {});
    expect((await guest.request(join, 'POST', {})).status).toBe(404);
  } finally {
    if (chatId) await f.db.conversation.delete({ where: { id: chatId } });
    await game.close();
    await f.close();
  }
}, 30000);

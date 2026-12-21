import type { database, Transaction } from '@lamma/database';
import { events } from '@lamma/event-contracts';
import type { LiveKit } from '@lamma/livekit';
import { enqueueMediaControl } from '@lamma/livekit/control';
import { allows, canAccessCall, canJoinCallMedia, mayUseFeature } from '@lamma/permissions';
import type { CallAction, CallStart } from '@lamma/validation';
import { randomUUIDv7 } from 'node:crypto';
import { visiblePage, type PageQuery } from '../social-pagination';
import { roomActor } from '../social-rooms/social-rooms.repository';
import { acceptsInteraction } from '../settings/interaction-settings.repository';

export const callRingMs = 30000;
export const callMediaName = (id: string) => 'call-' + id;
const openStates = ['RINGING', 'ACTIVE'] as const;
const roster = {
  participants: {
    include: {
      user: {
        select: {
          id: true,
          state: true,
          restrictedFeatures: true,
          profile: { select: { displayName: true } },
        },
      },
    },
    orderBy: { position: 'asc' },
  },
} as const;

async function findCall(tx: Transaction, id: string, lock = false) {
  if (lock) await tx.$queryRaw`SELECT id FROM calls WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.call.findUnique({ where: { id }, include: roster });
}

type Call = NonNullable<Awaited<ReturnType<typeof findCall>>>;

async function blockedGroup(tx: Transaction, ids: string[]) {
  return !!(await tx.userBlock.findFirst({
    where: { ownerId: { in: ids }, targetId: { in: ids } },
    select: { ownerId: true },
  }));
}

async function callContext(tx: Transaction, userId: string, id: string, lock = false) {
  const call = await findCall(tx, id, lock);
  const member = call?.participants.find((entry) => entry.userId === userId);
  if (
    !call ||
    !member ||
    !canAccessCall(
      member.user,
      member.userId,
      await blockedGroup(
        tx,
        call.participants.map((entry) => entry.userId),
      ),
    )
  )
    throw Error('NOT_FOUND');
  return { call, member };
}

export function effectiveCallState(state: Call['state'], ringUntil: Date, now = Date.now()) {
  return state === 'RINGING' && now >= +ringUntil ? 'MISSED' : state;
}

function view(call: Call, userId: string) {
  const expired = Date.now() >= +call.ringUntil;
  const state = effectiveCallState(call.state, call.ringUntil);
  const participants = call.participants.map((member) => ({
    id: member.userId,
    displayName: member.user.profile?.displayName ?? '',
    state: expired && member.state === 'INVITED' ? ('MISSED' as const) : member.state,
  }));
  return {
    id: call.id,
    initiatorId: call.initiatorId,
    viewerId: userId,
    mode: call.mode,
    state,
    viewerState: participants.find((member) => member.id === userId)!.state,
    createdAt: call.createdAt.toISOString(),
    ringUntil: call.ringUntil.toISOString(),
    connectedAt: call.connectedAt?.toISOString() ?? null,
    endedAt:
      call.endedAt?.toISOString() ?? (state === 'MISSED' ? call.ringUntil.toISOString() : null),
    participants,
  };
}

async function notifyCall(tx: Transaction, users: string[]) {
  const correlationId = randomUUIDv7();
  await tx.outboxEvent.createMany({
    data: users.map((aggregateId) => ({
      aggregateId,
      correlationId,
      schemaVersion: 1,
      eventType: events.callChanged,
      payload: {},
    })),
  });
}

export async function startCall(tx: Transaction, initiatorId: string, input: CallStart) {
  if (input.invitees.includes(initiatorId)) throw Error('INVALID_INPUT');
  const actor = await roomActor(tx, initiatorId);
  if (!actor || !mayUseFeature(actor, 'calls')) throw Error('DENIED');
  const users = [initiatorId, ...input.invitees];
  const [targets, blocked] = await Promise.all([
    tx.user.findMany({
      where: { id: { in: input.invitees } },
      select: {
        id: true,
        state: true,
        restrictedFeatures: true,
        profile: { select: { userId: true } },
      },
    }),
    blockedGroup(tx, users),
  ]);
  if (
    targets.length !== input.invitees.length ||
    targets.some(
      (target) =>
        !target.profile ||
        !mayUseFeature(target, 'calls') ||
        !allows(actor, 'calls', { ownerId: target.id, blocked }),
    )
  )
    throw Error('NOT_FOUND');
  const key = { initiatorId, clientId: input.clientId };
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`call:${initiatorId}:${input.clientId}`}, 0))`;
  const existing = await tx.call.findUnique({
    where: { initiatorId_clientId: key },
    select: { id: true },
  });
  if (existing) return existing;
  const allowed = await Promise.all(input.invitees.map((id) => acceptsInteraction(tx, initiatorId, id, 'incomingCalls')));
  if (allowed.some((value) => !value)) throw Error('NOT_FOUND');
  const now = new Date();
  const call = await tx.call.create({
    data: {
      ...key,
      mode: input.mode,
      createdAt: now,
      ringUntil: new Date(+now + callRingMs),
      participants: {
        create: users.map((userId, position) => ({
          userId,
          position,
          state: position ? 'INVITED' : 'ACCEPTED',
          answeredAt: position ? null : now,
        })),
      },
    },
    select: { id: true },
  });
  await notifyCall(tx, users);
  return call;
}

export async function readCall(tx: Transaction, userId: string, id: string) {
  return view((await callContext(tx, userId, id)).call, userId);
}

export async function listCalls(
  tx: Transaction,
  userId: string,
  query: PageQuery,
  incoming: boolean,
) {
  return visiblePage(
    query,
    (cursor) =>
      tx.call.findMany({
        where: {
          id: cursor ? { lt: cursor } : undefined,
          participants: { some: { userId, state: incoming ? 'INVITED' : undefined } },
          ...(incoming ? { state: { in: [...openStates] }, ringUntil: { gt: new Date() } } : {}),
        },
        select: { id: true },
        orderBy: { id: 'desc' },
        take: 50,
      }),
    (row) => row.id,
    async ({ id }) => {
      try {
        return await readCall(tx, userId, id);
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'NOT_FOUND') throw error;
        return undefined;
      }
    },
  );
}

async function finishCall(
  tx: Transaction,
  call: Call,
  state: 'ENDED' | 'MISSED' | 'DECLINED',
  now: Date,
) {
  await tx.call.update({ where: { id: call.id }, data: { state, endedAt: now } });
  await tx.callParticipant.updateMany({
    where: { callId: call.id, state: 'ACCEPTED' },
    data: { state: 'LEFT' },
  });
  await tx.callParticipant.updateMany({
    where: { callId: call.id, state: 'INVITED' },
    data: { state: 'MISSED', answeredAt: now },
  });
  if (call.connectedAt)
    return enqueueMediaControl(tx, call.id, { op: 'close', room: callMediaName(call.id) });
}

export async function changeCall(tx: Transaction, userId: string, id: string, { op }: CallAction) {
  const { call, member } = await callContext(tx, userId, id, true);
  const now = new Date();
  let commandId: string | undefined;
  if (call.state !== 'ACTIVE' && call.state !== 'RINGING')
    return { card: view(call, userId), commandId };
  if (op === 'hangup') {
    if (member.state !== 'ACCEPTED') throw Error('DENIED');
    const continuing = call.participants.filter(
      (peer) => peer.userId !== userId && peer.state === 'ACCEPTED',
    ).length;
    if (userId === call.initiatorId || continuing < 2) {
      commandId = await finishCall(tx, call, 'ENDED', now);
    } else {
      await tx.callParticipant.update({
        where: { callId_userId: { callId: id, userId } },
        data: { state: 'LEFT' },
      });
      commandId = await enqueueMediaControl(tx, id, {
        op: 'remove',
        room: callMediaName(id),
        identity: userId,
      });
    }
  } else {
    if (
      (op === 'accept' && member.state === 'ACCEPTED') ||
      (op === 'decline' && member.state === 'DECLINED')
    )
      return { card: view(call, userId), commandId };
    if (member.state !== 'INVITED' || now >= call.ringUntil) throw Error('CONFLICT');
    await tx.callParticipant.update({
      where: { callId_userId: { callId: id, userId } },
      data: { state: op === 'accept' ? 'ACCEPTED' : 'DECLINED', answeredAt: now },
    });
    if (op === 'accept' && call.state === 'RINGING') {
      await tx.call.update({ where: { id }, data: { state: 'ACTIVE', connectedAt: now } });
    } else if (
      op === 'decline' &&
      call.state === 'RINGING' &&
      !call.participants.some((peer) => peer.userId !== userId && peer.state === 'INVITED')
    ) {
      await finishCall(tx, call, 'DECLINED', now);
    }
  }
  await notifyCall(
    tx,
    call.participants.map((peer) => peer.userId),
  );
  return { card: view((await findCall(tx, id))!, userId), commandId };
}

export async function callGrant(tx: Transaction, media: LiveKit, userId: string, id: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR SHARE`;
  const { call, member } = await callContext(tx, userId, id, true);
  if (!canJoinCallMedia(call.state, member.state)) throw Error('DENIED');
  if (
    call.participants.some(
      (person) => person.state === 'ACCEPTED' && !mayUseFeature(person.user, 'calls'),
    )
  )
    throw Error('DENIED');
  const room = callMediaName(id);
  await media.prepare(room, call.participants.length);
  return media.join(room, userId, call.mode === 'VIDEO' ? 'video' : 'audio');
}

export async function disconnectAccountCalls(tx: Transaction, userId: string, now: Date) {
  const calls = await tx.call.findMany({
    where: {
      state: { in: [...openStates] },
      participants: { some: { userId, state: { in: ['ACCEPTED', 'INVITED'] } } },
    },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  for (const { id } of calls) {
    const call = await findCall(tx, id, true);
    if (!call || !openStates.some((state) => state === call.state)) continue;
    const member = call.participants.find((person) => person.userId === userId);
    if (member?.state !== 'ACCEPTED' && member?.state !== 'INVITED') continue;
    const peers = call.participants.filter((person) => person.userId !== userId);
    if (call.initiatorId === userId || (member.state === 'ACCEPTED' &&
        peers.filter((person) => person.state === 'ACCEPTED').length < 2)) {
      await finishCall(tx, call, 'ENDED', now);
    } else {
      await tx.callParticipant.update({
        where: { callId_userId: { callId: id, userId } },
        data: { state: member.state === 'ACCEPTED' ? 'LEFT' : 'DECLINED', answeredAt: now },
      });
      if (member.state === 'ACCEPTED') {
        await enqueueMediaControl(tx, id, { op: 'remove', room: callMediaName(id), identity: userId });
      }
    }
    await notifyCall(tx, call.participants.map((person) => person.userId));
  }
}

export async function maintainCalls(db: ReturnType<typeof database>) {
  const candidates = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM calls c WHERE c.state IN ('RINGING', 'ACTIVE') AND (
      (c.ring_until <= NOW() AND EXISTS (
        SELECT 1 FROM call_participants p WHERE p.call_id = c.id AND p.state = 'INVITED'
      )) OR EXISTS (
        SELECT 1 FROM call_participants a JOIN user_blocks b ON b.owner_id = a.user_id
        JOIN call_participants d ON d.call_id = a.call_id AND d.user_id = b.target_id
        WHERE a.call_id = c.id
      )
    ) ORDER BY c.id LIMIT 25
  `;
  for (const { id } of candidates) {
    await db.$transaction(async (tx) => {
      const call = await findCall(tx, id, true);
      if (!call || (call.state !== 'RINGING' && call.state !== 'ACTIVE')) return;
      const users = call.participants.map((peer) => peer.userId);
      const now = new Date();
      if (await blockedGroup(tx, users)) await finishCall(tx, call, 'ENDED', now);
      else if (now >= call.ringUntil) {
        if (call.state === 'RINGING') await finishCall(tx, call, 'MISSED', call.ringUntil);
        else
          await tx.callParticipant.updateMany({
            where: { callId: id, state: 'INVITED' },
            data: { state: 'MISSED', answeredAt: call.ringUntil },
          });
      } else return;
      await notifyCall(tx, users);
    });
  }
}

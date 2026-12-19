import type { Transaction } from '@lamma/database';
import { enqueueMediaControl } from '@lamma/livekit/control';
import { canModerateRoomMember } from '@lamma/permissions';
import type { SocialRoomAction, SocialRoomRole } from '@lamma/validation';
import { createRoom as createGameRoom } from '../games/games.repository';
import {
  activeMember,
  activeRoomMember,
  lockSpeedDatingMembership,
  maxRoomListeners,
  maxRoomSpeakers,
  mediaBlocked,
  roomContext,
  roomCounts,
  roomMediaName,
  type RoomScope,
} from './social-rooms.repository';
import { eligibleRoomAdult, isRoomStaff } from './social-rooms.policy';

export async function moderateRoom(
  tx: Transaction,
  actorId: string,
  id: string,
  action: SocialRoomAction,
  scope: RoomScope = 'social',
): Promise<{ commandId?: string; gameRoomId?: string }> {
  if (scope === 'dating') await lockSpeedDatingMembership(tx);
  const context = await roomContext(tx, actorId, id, true, scope);
  const { room, member } = context;
  const media = roomMediaName(id);
  const now = new Date();
  const event = (kind: string, targetId?: string) =>
    tx.socialRoomEvent.create({
      data: { roomId: id, actorId, kind, targetId },
    });

  if (action.op === 'end') {
    if (actorId !== room.ownerId) throw Error('DENIED');
    if (!room.endedAt) {
      await tx.socialRoom.update({ where: { id }, data: { endedAt: now } });
      await tx.socialRoomMember.updateMany({
        where: { roomId: id, ...activeRoomMember },
        data: { leftAt: now },
      });
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id } });
      await event('ENDED');
    }
    return { commandId: await enqueueMediaControl(tx, id, { op: 'close', room: media }) };
  }

  const membershipKey = (userId: string) => ({ roomId_userId: { roomId: id, userId } });

  if (action.op === 'leave') {
    if (!member?.joinedAt) throw Error('NOT_FOUND');
    if (!member.leftAt && !room.endedAt) {
      await tx.socialRoomMember.update({ where: membershipKey(actorId), data: { leftAt: now } });
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id, userId: actorId } });
      await event('LEFT');
    }
    return {
      commandId: await enqueueMediaControl(tx, id, {
        op: 'remove',
        room: media,
        identity: actorId,
      }),
    };
  }

  const role = activeMember(context);
  if (action.op === 'requestSpeaker' || action.op === 'cancelSpeaker') {
    if (role !== 'LISTENER') throw Error('DENIED');
    if (action.op === 'requestSpeaker') {
      await tx.socialRoomSpeakingRequest.createMany({
        data: [{ roomId: id, userId: actorId }],
        skipDuplicates: true,
      });
    } else {
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id, userId: actorId } });
    }
    return {};
  }
  if (!isRoomStaff(role)) throw Error('DENIED');

  if (action.op === 'lock' || action.op === 'chat') {
    if (action.op === 'lock' && role === 'MODERATOR') throw Error('DENIED');
    const values =
      action.op === 'lock' ? { locked: action.enabled } : { chatEnabled: action.enabled };
    await tx.socialRoom.update({ where: { id }, data: values });
    await event(
      action.op === 'lock'
        ? action.enabled
          ? 'LOCKED'
          : 'UNLOCKED'
        : action.enabled
          ? 'CHAT_ENABLED'
          : 'CHAT_DISABLED',
    );
    return {};
  }
  if (action.op === 'game') {
    if (role === 'MODERATOR') throw Error('DENIED');
    const game = await createGameRoom(tx, actorId, action.game);
    if (!('roomId' in game)) throw Error('CONFLICT');
    const previous = await tx.socialRoomEvent.findFirst({
      where: { roomId: id, kind: 'GAME_OPENED', targetId: game.roomId },
    });
    if (!previous) await event('GAME_OPENED', game.roomId);
    return { gameRoomId: game.roomId };
  }
  if (!('userId' in action)) throw Error('INVALID_INPUT');
  const targetId = action.userId;
  const target = await tx.socialRoomMember.findUnique({
    where: membershipKey(targetId),
    include: {
      role: true,
      speakingRequest: true,
      user: { include: { profile: { select: { birthDate: true } } } },
    },
  });
  const targetRole = target?.role?.access;
  if (!targetRole || targetId === actorId || !canModerateRoomMember(role, targetRole))
    throw Error('DENIED');
  if (!target.joinedAt) throw Error('NOT_FOUND');
  if (action.op === 'ban' || action.op === 'remove') {
    const ban =
      action.op === 'ban' &&
      (await tx.socialRoomBan.createMany({
        data: [{ roomId: id, userId: targetId }],
        skipDuplicates: true,
      }));
    if (!target.leftAt) {
      await tx.socialRoomMember.update({
        where: membershipKey(targetId),
        data: { leftAt: now, role: { update: { access: 'LISTENER' } } },
      });
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id, userId: targetId } });
    }
    if (!target.leftAt || (ban && ban.count))
      await event(action.op === 'ban' ? 'BANNED' : 'REMOVED', targetId);
    return {
      commandId: await enqueueMediaControl(tx, id, {
        op: 'remove',
        room: media,
        identity: targetId,
      }),
    };
  }
  if (
    target.leftAt ||
    !eligibleRoomAdult(target.user) ||
    (await mediaBlocked(tx, actorId, [targetId]))
  )
    throw Error('NOT_FOUND');
  if (action.op === 'mute') {
    await event('MUTED', targetId);
    return {
      commandId: await enqueueMediaControl(tx, id, { op: 'mute', room: media, identity: targetId }),
    };
  }
  if (action.op === 'transfer' && role !== 'HOST') throw Error('DENIED');
  if (action.op === 'role' && role !== 'HOST') throw Error('DENIED');
  if (action.op === 'approve' && (!target.speakingRequest || targetRole !== 'LISTENER'))
    throw Error('CONFLICT');
  const nextRole: SocialRoomRole =
    action.op === 'transfer' ? 'HOST' : action.op === 'role' ? action.role : 'SPEAKER';
  if (nextRole === targetRole) return {};
  if (targetRole === 'LISTENER' || nextRole === 'LISTENER') {
    const count = await roomCounts(tx, id);
    if (
      nextRole === 'LISTENER'
        ? count.listeners >= maxRoomListeners
        : count.speakers >= maxRoomSpeakers
    )
      throw Error('CONFLICT');
  }
  if (action.op === 'transfer') {
    await tx.socialRoomMember.update({
      where: membershipKey(actorId),
      data: {
        invitedAt: member?.invitedAt ?? now,
        registeredAt: member?.registeredAt ?? now,
        role: { update: { access: 'CO_HOST' } },
      },
    });
    await tx.socialRoom.update({ where: { id }, data: { ownerId: targetId } });
  }
  await tx.socialRoomRole.update({ where: membershipKey(targetId), data: { access: nextRole } });
  await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: id, userId: targetId } });
  await event(action.op === 'transfer' ? 'TRANSFERRED' : 'ROLE_CHANGED', targetId);
  if (nextRole === 'LISTENER') {
    return {
      commandId: await enqueueMediaControl(tx, id, {
        op: 'remove',
        room: media,
        identity: targetId,
      }),
    };
  }
  if (targetRole === 'LISTENER') {
    return {
      commandId: await enqueueMediaControl(tx, id, {
        op: 'publishAudio',
        room: media,
        identity: targetId,
      }),
    };
  }
  return {};
}

import { mayManage, type StaffSection } from '@lamma/permissions';
import { type StaffCommand } from '@lamma/validation';
import type { Transaction, database } from '@lamma/database';
import { enqueueMediaControl } from '@lamma/livekit/control';
import { activeRoomMember, roomMediaName } from '../social-rooms/social-rooms.repository';
import { storeQuestions } from '../games/questions.repository';
import {
  recordMockObservation,
  settlePayment,
  markMockReconciled,
  reconcileMockPayments,
} from '../payments/settlement.repository';
import type { Actor } from './guard.repository';
export const operationSections: Record<StaffCommand['op'], StaffSection> = {
  end: 'rooms',
  approve: 'questions',
  translate: 'questions',
  import: 'questions',
  refund: 'payments',
  feature: 'campaigns',
  flag: 'flags',
  reconcile: 'economy',
};
export async function execute(tx: Transaction, actor: Actor, c: StaffCommand) {
  if (!mayManage(actor.role, operationSections[c.op])) throw Error('DENIED');
  switch (c.op) {
    case 'end': {
      const now = new Date();
      const ended = await tx.socialRoom.updateMany({
        where: { id: c.id, endedAt: null, kind: { not: 'SPEED_DATING' } },
        data: { endedAt: now },
      });
      if (!ended.count) throw Error('CONFLICT');
      await tx.socialRoomMember.updateMany({
        where: { roomId: c.id, ...activeRoomMember },
        data: { leftAt: now },
      });
      await tx.socialRoomSpeakingRequest.deleteMany({ where: { roomId: c.id } });
      await enqueueMediaControl(tx, c.id, { op: 'close', room: roomMediaName(c.id) });
      break;
    }
    case 'import': {
      const game = await tx.gameDefinition.findUniqueOrThrow({
        where: { slug: 'egyptian-trivia' },
      });
      await storeQuestions(tx, actor.id, c.input, game);
      break;
    }
    case 'approve':
    case 'translate': {
      const [q] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM question_bank WHERE id=${c.id}::uuid AND status='pending_review' FOR UPDATE`;
      if (!q) throw Error('CONFLICT');
      if (c.op === 'translate') {
        const { a, b, c: third, d, prompt, correct } = c.content;
        const content = { prompt, a, b, c: third, d, correct };
        await tx.questionTranslation.upsert({
          where: { questionId_locale: { questionId: q.id, locale: c.locale } },
          update: { content },
          create: { questionId: q.id, locale: c.locale, content },
        });
      } else {
        const current = await tx.questionTranslation.findMany({ where: { questionId: q.id } });
        if (!['ar-EG', 'en'].every((locale) => current.some((t) => t.locale === locale)))
          throw Error('CONFLICT');
        await tx.questionBank.update({
          where: { id: q.id },
          data: { status: 'approved', reviewedAt: new Date() },
        });
        // Staff identities are separate from consumer reviewers. The transaction records the review in audit_logs.
      }
      break;
    }
    case 'feature':
      await tx.featuredContent.update({ where: { id: c.id }, data: { active: c.active } });
      break;
    case 'flag':
      if (c.active && process.env.NODE_ENV === 'production') throw Error('DENIED');
      await tx.featureFlag.update({ where: { key: c.key }, data: { enabled: c.active } });
      break;
    case 'refund':
    case 'reconcile':
      if (process.env.NODE_ENV === 'production' || process.env.PAYMENT_PROVIDER !== 'mock')
        throw Error('DENIED');
      if (c.op === 'refund')
        return (await tx.order.findUniqueOrThrow({ where: { id: c.id }, select: { userId: true } }))
          .userId;
  }
}
export async function finishPayment(
  db: ReturnType<typeof database>,
  command: StaffCommand,
  userId: string | undefined,
) {
  if (command.op === 'refund' && userId) {
    const event = await recordMockObservation(db, userId, command.id, 'refund');
    await settlePayment(db, 'mock', event);
    await markMockReconciled(db, event.eventId);
  } else if (command.op === 'reconcile') await reconcileMockPayments(db);
}

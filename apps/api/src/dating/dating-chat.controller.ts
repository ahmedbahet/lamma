import { Controller, Get, Inject, Post, Put, Req, Res } from '@nestjs/common';
import { mayUseFeature } from '@lamma/permissions';
import {
  datingAccepted,
  datingChatConsent,
  datingChatInput,
  datingChatReport,
  datingChatView,
  datingUserId,
  empty,
  messageAck,
  messagePageQuery,
} from '@lamma/validation';
import type { Transaction } from '@lamma/database';
import { SessionService } from '../auth/session.service';
import {
  createDatingConversation,
  datingConversation,
} from '../messaging/conversations.repository';
import { sendMessage } from '../messaging/messaging.repository';
import { recoverMessages } from '../messaging/recovery.repository';
import { reportMessage } from '../messaging/reports.repository';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { datingAccount } from './dating.repository';
import { DatingService } from './dating.service';
import { lockDatingPair, ownDatingMatch, setDatingChatConsent } from './matches.repository';

@Controller('dating/matches/:matchId/chat')
export class DatingChatController {
  constructor(
    @Inject(SessionService) readonly sessions: SessionService,
    @Inject(DatingService) readonly dating: DatingService,
  ) {}

  private async match(tx: Transaction, id: string, matchId: string, check = true) {
    const existing = await ownDatingMatch(tx, matchId, id);
    if (!existing) throw Error('NOT_FOUND');
    const peerId = existing.lowId === id ? existing.highId : existing.lowId;
    await lockDatingPair(tx, id, peerId);
    const match = await ownDatingMatch(tx, matchId, id);
    if (!match) throw Error('NOT_FOUND');
    if (check) {
      if (match.closedAt) throw Error('NOT_FOUND');
      const now = new Date();
      await this.dating.requireCandidate(tx, id, peerId, now);
      const actor = await datingAccount(tx, id);
      const peer = await datingAccount(tx, peerId);
      if (
        !actor?.datingEnrollment ||
        !peer?.datingEnrollment ||
        !mayUseFeature(actor, 'messages') ||
        !mayUseFeature(peer, 'messages') ||
        match.createdAt < actor.datingEnrollment.optedInAt ||
        match.createdAt < peer.datingEnrollment.optedInAt
      )
        throw Error('NOT_FOUND');
    }
    return match;
  }

  private async chatId(
    tx: Transaction,
    match: { id: string; lowChatAt: Date | null; highChatAt: Date | null },
  ) {
    if (!match.lowChatAt || !match.highChatAt) return null;
    return (await datingConversation(tx, match.id))?.id ?? null;
  }

  private request(
    req: Request,
    res: Response,
    run: (tx: Transaction, id: string, matchId: string) => Promise<unknown>,
  ) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      const matchId = validated(datingUserId, req.params.matchId);
      return this.dating.db.$transaction((tx) => run(tx, id, matchId));
    });
  }

  @Get()
  read(@Req() req: Request, @Res() res: Response) {
    return this.request(req, res, async (tx, id, matchId) => {
      const query = validated(messagePageQuery, req.query);
      const match = await this.match(tx, id, matchId);
      const conversation = await this.chatId(tx, match);
      return datingChatView.parse({
        consented: !!(match.lowId === id ? match.lowChatAt : match.highChatAt),
        messages: conversation
          ? await recoverMessages(tx, id, conversation, query, 'dating')
          : null,
      });
    });
  }

  @Put('consent')
  consent(@Req() req: Request, @Res() res: Response) {
    return this.request(req, res, async (tx, id, matchId) => {
      validated(empty, req.query);
      const { enabled } = validated(datingChatConsent, req.body);
      const match = await this.match(tx, id, matchId, enabled);
      const own = match.lowId === id ? match.lowChatAt : match.highChatAt;
      const next = await setDatingChatConsent(
        tx,
        matchId,
        match.lowId === id,
        enabled ? (own ?? new Date()) : null,
      );
      if (next.lowChatAt && next.highChatAt && !(await datingConversation(tx, matchId)))
        await createDatingConversation(tx, next);
      return datingAccepted.parse({ accepted: true });
    });
  }

  @Post()
  send(@Req() req: Request, @Res() res: Response) {
    return this.request(req, res, async (tx, id, matchId) => {
      validated(empty, req.query);
      const input = validated(datingChatInput, req.body);
      const conversation = await this.chatId(tx, await this.match(tx, id, matchId));
      if (!conversation) throw Error('DENIED');
      return messageAck.parse(await sendMessage(tx, id, conversation, input, 'dating'));
    });
  }

  @Post('report')
  report(@Req() req: Request, @Res() res: Response) {
    return this.request(req, res, async (tx, id, matchId) => {
      validated(empty, req.query);
      const { messageId, reason } = validated(datingChatReport, req.body);
      const conversation = await this.chatId(tx, await this.match(tx, id, matchId));
      if (!conversation) throw Error('DENIED');
      await reportMessage(tx, id, conversation, messageId, { reason }, 'dating');
      return datingAccepted.parse({ accepted: true });
    });
  }
}

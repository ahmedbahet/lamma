import { channel } from 'node:diagnostics_channel';
import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  chatId,
  chatDetail,
  chatDone,
  chatKey,
  chatList,
  chatListQuery,
  chatPreferenceIntent,
  chatReceipt,
  createGroupChat,
  groupChatIntent,
  openDirectChat,
  empty,
  messageAck,
  messageIntent,
  messagePage,
  messagePageQuery,
  messageRequestIntent,
  messageSend,
  invitationRoom,
  forwardMessage,
  chatSearchQuery,
  chatSearchPage,
  messageReport,
  coinPurchase,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { sendMessage, joinChatInvitation } from './messaging.repository';
import { sendCosmeticGift } from './gifts.repository';
import { recoverMessages } from './recovery.repository';
import { forwardFromHistory, searchHistory } from './history.repository';
import { reportMessage } from './reports.repository';
import { respondToRequest } from './requests.repository';
import { acknowledge, changeMessage, preferences } from './actions.repository';
import { RiskRepository } from '../auth/risk.repository';
import { digest } from '../auth/challenge.service';
import {
  createGroup,
  getChat,
  listChats,
  manageGroup,
  openDirect,
} from './conversations.repository';

@Controller('chats')
class MessagingController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const query = validated(chatListQuery, req.query);
      return chatList.parse(await listChats(this.sessions.repo.db, actor, query));
    });
  }

  @Post('direct')
  open(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor, _guest, sessionId) => {
      validated(empty, req.query);
      const input = validated(openDirectChat, req.body);
      const db = this.sessions.repo.db;
      if (input.initial) {
        const session = await db.session.findUniqueOrThrow({ where: { id: sessionId } });
        await new RiskRepository(db).reserve(session, {
          action: 'chat_request_session',
          subjectHash: digest(sessionId),
          limit: 20,
          deviceLimit: 40,
          windowMs: 86400000,
        });
      }
      return chatKey.parse(await db.$transaction((tx) => openDirect(tx, actor, input)));
    });
  }

  @Post(':id/request')
  requestAction(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(messageRequestIntent, req.body);
      return chatDone.parse(
        await this.sessions.repo.db.$transaction((tx) => respondToRequest(tx, actor, id, input)),
      );
    });
  }

  @Post('groups')
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const input = validated(createGroupChat, req.body);
      return chatKey.parse(
        await this.sessions.repo.db.$transaction((tx) => createGroup(tx, actor, input)),
      );
    });
  }

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      return chatDetail.parse(
        await this.sessions.repo.db.$transaction((tx) => getChat(tx, actor, id)),
      );
    });
  }

  @Post(':id/group')
  group(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(groupChatIntent, req.body);
      return chatDone.parse(
        await this.sessions.repo.db.$transaction((tx) => manageGroup(tx, actor, id, input)),
      );
    });
  }

  @Get(':id/messages')
  history(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const id = validated(chatId, req.params.id);
      const query = validated(messagePageQuery, req.query);
      return messagePage.parse(
        await this.sessions.repo.db.$transaction((tx) => recoverMessages(tx, actor, id, query)),
      );
    });
  }

  @Post(':id/gifts')
  gift(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(coinPurchase, req.body);
      return messageAck.parse(
        await this.sessions.repo.db.$transaction((tx) => sendCosmeticGift(tx, actor, id, input)),
      );
    });
  }

  @Post(':id/messages/:messageId')
  change(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const messageId = validated(chatId, req.params.messageId);
      const input = validated(messageIntent, req.body);
      return chatDone.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          changeMessage(tx, actor, id, messageId, input),
        ),
      );
    });
  }

  @Post(':id/preferences')
  prefer(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(chatPreferenceIntent, req.body);
      return chatDone.parse(
        await this.sessions.repo.db.$transaction((tx) => preferences(tx, actor, id, input)),
      );
    });
  }

  @Post(':id/receipts')
  receipts(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(chatReceipt, req.body);
      const { delivered, ok } = await this.sessions.repo.db.$transaction((tx) =>
        acknowledge(tx, actor, id, input),
      );
      if (delivered) channel('lamma.business').publish({ event: 'delivery_ack', amount: delivered });
      return chatDone.parse({ ok });
    });
  }

  @Post(':id/messages')
  send(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(messageSend, req.body);
      const ack = await this.sessions.repo.db.$transaction((tx) =>
        sendMessage(tx, actor, id, input),
      );
      return messageAck.parse(ack);
    });
  }

  @Post(':id/messages/:messageId/join')
  join(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      validated(empty, req.body);
      const id = validated(chatId, req.params.id);
      const messageId = validated(chatId, req.params.messageId);
      return invitationRoom.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          joinChatInvitation(tx, actor, id, messageId),
        ),
      );
    });
  }

  @Post(':id/search')
  search(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(chatSearchQuery, req.body);
      return chatSearchPage.parse(
        await this.sessions.repo.db.$transaction((tx) => searchHistory(tx, actor, id, input)),
      );
    });
  }

  @Post(':id/messages/:messageId/forward')
  forward(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const messageId = validated(chatId, req.params.messageId);
      const input = validated(forwardMessage, req.body);
      return messageAck.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          forwardFromHistory(tx, actor, id, messageId, input),
        ),
      );
    });
  }

  @Post(':id/messages/:messageId/report')
  report(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const messageId = validated(chatId, req.params.messageId);
      const input = validated(messageReport, req.body);
      return chatDone.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          reportMessage(tx, actor, id, messageId, input),
        ),
      );
    });
  }
}

@Module({ imports: [AuthModule], controllers: [MessagingController] })
export class MessagingModule {}

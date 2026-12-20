import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { supportAttachmentLink, deliveryQuery, empty, gameId, supportCreate, supportCreated, supportCursor, supportDetail,
  supportList, supportReply, supportStaffReply } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { authorizeTicketAttachment, createTicket, listTickets, replyToTicket, staffTicketDetail, staffTicketReply, ticketDetail } from './support.repository';
import { issue, verify } from '../media/delivery.service';
import { storage } from '@lamma/config/storage';
import { mediaLimits } from '@lamma/config/media-limits';

@Controller('support/tickets')
class SupportController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account) => {
      const { cursor } = validated(supportCursor, req.query);
      return supportList.parse(await listTickets(this.sessions.repo.db, account, cursor));
    });
  }

  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account) => {
      validated(empty, req.query);
      const input = validated(supportCreate, req.body);
      return supportCreated.parse(await this.sessions.repo.db.$transaction((tx) => createTicket(tx, account, input)));
    });
  }

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account) => {
      const id = validated(gameId, req.params.id);
      const { cursor } = validated(supportCursor, req.query);
      return supportDetail.parse(await ticketDetail(this.sessions.repo.db, account, id, cursor));
    });
  }

  @Post(':id')
  reply(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id);
      const input = validated(supportReply, req.body);
      return supportCreated.parse(await this.sessions.repo.db.$transaction((tx) => replyToTicket(tx, account, id, input)));
    });
  }

  @Get(':id/attachments/:asset/link')
  attachmentLink(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account, _, session) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id), asset = validated(gameId, req.params.asset);
      await this.sessions.repo.db.$transaction((tx) => authorizeTicketAttachment(tx, account, session, id, asset, false));
      const link = issue(this.sessions.secret!, account, asset, 'display');
      return supportAttachmentLink.parse({
        ...link, url: '/api/v1/support/tickets/' + id + '/attachments/' + asset + new URL(link.url, 'http://localhost').search,
      });
    });
  }

  @Get(':id/attachments/:asset')
  attachment(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account, _, session) => {
      const id = validated(gameId, req.params.id), asset = validated(gameId, req.params.asset);
      const query = validated(deliveryQuery, req.query);
      if (query.variant !== 'display') throw Error('NOT_FOUND');
      verify(this.sessions.secret!, account, asset, query);
      const authorize = (audit: boolean) => this.sessions.repo.db.$transaction(
        (tx) => authorizeTicketAttachment(tx, account, session, id, asset, audit),
      );
      await authorize(false);
      const body = await storage().get('media/' + asset + '/display.webp', undefined, mediaLimits.photo);
      verify(this.sessions.secret!, account, asset, query);
      await authorize(true);
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.end(body);
    });
  }
}

@Controller('support/staff/tickets')
class SupportStaffController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account, _, session) => {
      const id = validated(gameId, req.params.id);
      const { cursor } = validated(supportCursor, req.query);
      return supportDetail.parse(await this.sessions.repo.db.$transaction(
        (tx) => staffTicketDetail(tx, account, session, id, cursor),
      ));
    });
  }

  @Post(':id')
  reply(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (account, _, session) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id);
      const input = validated(supportStaffReply, req.body);
      return supportCreated.parse(await this.sessions.repo.db.$transaction(
        (tx) => staffTicketReply(tx, account, session, id, input),
      ));
    });
  }
}

@Module({ imports: [AuthModule], controllers: [SupportController, SupportStaffController] })
export class SupportModule {}

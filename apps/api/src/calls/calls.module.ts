import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  callAction,
  callCard,
  callId,
  callKey,
  callPage,
  callStart,
  empty,
  mediaCredentials,
  pageQuery,
} from '@lamma/validation';
import { deliverMediaControl } from '@lamma/livekit/control';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { digest } from '../auth/challenge.service';
import { RiskRepository } from '../auth/risk.repository';
import { configuredLiveKit } from '../livekit/livekit.module';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { callGrant, changeCall, listCalls, readCall, startCall } from './calls.repository';

@Controller('calls')
class CallsController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Post()
  start(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor, _guest, sessionId) => {
      if (!configuredLiveKit('calls')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const input = validated(callStart, req.body);
      const db = this.sessions.repo.db;
      const session = await db.session.findUniqueOrThrow({ where: { id: sessionId } });
      await new RiskRepository(db).reserve(session, {
        action: 'call_start',
        subjectHash: digest(actor),
        limit: 8,
        deviceLimit: 16,
        windowMs: 60000,
      });
      return callKey.parse(await db.$transaction((tx) => startCall(tx, actor, input)));
    });
  }

  private list(req: Request, res: Response, incoming: boolean) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('calls')) throw Error('NOT_FOUND');
      return callPage.parse(
        await listCalls(this.sessions.repo.db, actor, validated(pageQuery, req.query), incoming),
      );
    });
  }

  @Get('history')
  history(@Req() req: Request, @Res() res: Response) {
    return this.list(req, res, false);
  }

  @Get('incoming')
  incoming(@Req() req: Request, @Res() res: Response) {
    return this.list(req, res, true);
  }

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('calls')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      return callCard.parse(
        await readCall(this.sessions.repo.db, actor, validated(callId, req.params.id)),
      );
    });
  }

  @Post(':id/actions')
  action(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const media = configuredLiveKit('calls');
      if (!media) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const input = validated(callAction, req.body);
      const id = validated(callId, req.params.id);
      const db = this.sessions.repo.db;
      const result = await db.$transaction((tx) => changeCall(tx, actor, id, input));
      if (result.commandId) await deliverMediaControl(db, media, result.commandId);
      return callCard.parse(result.card);
    });
  }

  @Post(':id/token')
  token(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const media = configuredLiveKit('calls');
      if (!media) throw Error('NOT_FOUND');
      validated(empty, req.query);
      validated(empty, req.body);
      const id = validated(callId, req.params.id);
      return mediaCredentials.parse(
        await this.sessions.repo.db.$transaction((tx) => callGrant(tx, media, actor, id), {
          timeout: 10000,
        }),
      );
    });
  }
}

@Module({ imports: [AuthModule], controllers: [CallsController] })
export class CallsModule {}

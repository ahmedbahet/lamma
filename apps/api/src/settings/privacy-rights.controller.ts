import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import {
  acceptPolicyVersion, dataExportView, empty, gameId, requestAccountDeletion, requestDataExport, sharedExport,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { DatingService } from '../dating/dating.service';
import { downloadShared } from './shared-export.repository';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import {
  acceptPublishedPolicy, beginAccountDeletion, expediteAccountDeletion, myDataExport, queueDataExport, requireReauthentication,
} from './privacy-rights.repository';

@Controller('settings/privacy-rights')
export class PrivacyRightsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService, @Inject(DatingService) readonly dating: DatingService) {}

  @Get('export')
  exportStatus(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      return dataExportView.parse(await myDataExport(this.sessions.repo.db, id, sessionId));
    });
  }

  @Post('export/download')
  download(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      validated(empty, req.body);
      if (this.sessions.config.NODE_ENV === 'production') throw Error('DENIED');
      const db = this.sessions.repo.db;
      const result = await db.$transaction(
        (tx) => downloadShared(tx, id, sessionId, this.sessions.secret!, this.dating),
        { timeout: 30000, isolationLevel: 'RepeatableRead' },
      );
      if (Date.parse(result.expiresAt) <= Date.now()) throw Error('DENIED');
      return sharedExport.parse(result);
    });
  }

  @Post('export')
  export(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      const { password } = validated(requestDataExport, req.body);
      await requireReauthentication(this.sessions.repo.db, id, sessionId, password, (tx) => queueDataExport(tx, id, sessionId));
      return { ok: true };
    });
  }

  @Post('deletion')
  deleteAccount(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      if (this.sessions.config.NODE_ENV === 'production') throw Error('DENIED');
      const { password } = validated(requestAccountDeletion, req.body);
      await requireReauthentication(this.sessions.repo.db, id, sessionId, password, (tx) => beginAccountDeletion(tx, id));
      this.sessions.cookie(res, '');
      return { ok: true };
    });
  }

  @Post('policy-acceptances')
  accept(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const { document, version } = validated(acceptPolicyVersion, req.body);
      await this.sessions.repo.db.$transaction((tx) => acceptPublishedPolicy(tx, id, document, version));
      return { ok: true };
    });
  }

  @Post('deletion/:id/expedite')
  expedite(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      validated(empty, req.body);
      if (this.sessions.config.NODE_ENV === 'production') throw Error('DENIED');
      const requestId = validated(gameId, req.params.id);
      await this.sessions.repo.db.$transaction((tx) => expediteAccountDeletion(tx, requestId, id, sessionId));
      return { ok: true };
    });
  }
}

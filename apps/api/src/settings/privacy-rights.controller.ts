import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import {
  acceptPolicyVersion, dataExportView, empty, gameId, requestAccountDeletion, requestDataExport,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import {
  acceptPublishedPolicy, beginAccountDeletion, expediteAccountDeletion, myDataExport, queueDataExport, requireReauthentication,
} from './privacy-rights.repository';

@Controller('settings/privacy-rights')
export class PrivacyRightsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get('export')
  exportStatus(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      return dataExportView.parse(await myDataExport(this.sessions.repo.db, id));
    });
  }

  @Post('export')
  export(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _, sessionId) => {
      validated(empty, req.query);
      const { password } = validated(requestDataExport, req.body);
      await requireReauthentication(this.sessions.repo.db, id, sessionId, password, (tx) => queueDataExport(tx, id));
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

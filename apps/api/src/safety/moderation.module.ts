import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { empty, gameId, moderationDone, moderationMutation, moderationQueueQuery,
  moderationQueueView, moderationEvidenceView, moderationAppealInput, myModerationDecisionsView } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { appealModerationDecision, moderationEvidence, moderationQueue, mutateModerationCase,
  myModerationDecisions } from './moderation.repository';
import { mockModerationAssist } from './moderation-assist';

@Controller('moderation/cases')
class ModerationController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId, _, sessionId) => {
      const { cursor } = validated(moderationQueueQuery, req.query);
      return moderationQueueView.parse(await this.sessions.repo.db.$transaction(
        (tx) => moderationQueue(tx, userId, sessionId, cursor),
      ));
    });
  }

  @Get(':id/evidence')
  evidence(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId, _, sessionId) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id);
      const assist = this.sessions.config.NODE_ENV === 'production' ? undefined : mockModerationAssist;
      return moderationEvidenceView.parse(await this.sessions.repo.db.$transaction(
        (tx) => moderationEvidence(tx, userId, sessionId, id, assist),
      ));
    });
  }

  @Post(':id')
  mutate(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId, _, sessionId) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id);
      const input = validated(moderationMutation, req.body);
      return moderationDone.parse(await this.sessions.repo.db.$transaction(
        (tx) => mutateModerationCase(tx, userId, sessionId, id, input),
      ));
    });
  }
}

@Controller('moderation/decisions')
class ModerationDecisionsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId) => {
      const { cursor } = validated(moderationQueueQuery, req.query);
      return myModerationDecisionsView.parse(await myModerationDecisions(this.sessions.repo.db, userId, cursor));
    });
  }

  @Post(':id/appeal')
  appeal(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId) => {
      validated(empty, req.query);
      const id = validated(gameId, req.params.id);
      const input = validated(moderationAppealInput, req.body);
      return moderationDone.parse(await this.sessions.repo.db.$transaction(
        (tx) => appealModerationDecision(tx, userId, id, input),
      ));
    });
  }
}

@Module({ imports: [AuthModule], controllers: [ModerationController, ModerationDecisionsController] })
export class ModerationModule {}

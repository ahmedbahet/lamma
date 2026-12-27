import { channel } from 'node:diagnostics_channel';
import { phoneIndex } from '../auth/phone';
import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { empty, gameId, moderationDone, moderationMutation, moderationQueueQuery,
  moderationQueueView, moderationEvidenceView, moderationAppealInput, myModerationDecisionsView,
  suspendedDecisionQuery, suspendedAppealInput } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { appealModerationDecision, moderationEvidence, moderationQueue, mutateModerationCase,
  myModerationDecisions } from './moderation.repository';
import { mockModerationAssist } from './moderation-assist';
import { PasswordService } from '../auth/password.service';
import { RiskService } from '../auth/risk.service';
import { RiskRepository } from '../auth/risk.repository';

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
      const result = await this.sessions.repo.db.$transaction(
        (tx) => mutateModerationCase(tx, userId, sessionId, id, input),
      );
      if ('triageMs' in result)
        channel('lamma.duration').publish({ name: 'moderation_triage', ms: result.triageMs });
      return moderationDone.parse({ ok: result.ok });
    });
  }
}

@Controller('moderation/decisions')
class ModerationDecisionsController {
  private readonly passwords = new PasswordService();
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

  @Post('suspended')
  listSuspended(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (_, guest, sessionId) => {
      validated(empty, req.query);
      if (!guest) throw Error('DENIED');
      const { phone, password, cursor } = validated(suspendedDecisionQuery, req.body);
      const userId = await this.suspendedIdentity(sessionId, phone, password);
      return myModerationDecisionsView.parse(await myModerationDecisions(this.sessions.repo.db, userId, cursor));
    }, true);
  }

  @Post(':id/suspended-appeal')
  submitSuspended(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (_, guest, sessionId) => {
      validated(empty, req.query);
      if (!guest) throw Error('DENIED');
      const id = validated(gameId, req.params.id);
      const { phone, password, appeal } = validated(suspendedAppealInput, req.body);
      const userId = await this.suspendedIdentity(sessionId, phone, password);
      return moderationDone.parse(await this.sessions.repo.db.$transaction(
        (tx) => appealModerationDecision(tx, userId, id, appeal),
      ));
    }, true);
  }

  private async suspendedIdentity(sessionId: string, phone: string, password: string) {
    const db = this.sessions.repo.db;
    const session = await db.session.findFirst({
      where: { id: sessionId, userId: null, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!session) throw Error('DENIED');
    const risk = new RiskService(new RiskRepository(db));
    const attempt = await risk.reserve('login', session, phone);
    const identity = await db.authIdentity.findFirst({
      where: { kind: 'phone', value: phoneIndex(phone), verifiedAt: { not: null }, user: { state: 'SUSPENDED' } },
      select: { userId: true, user: { select: { password: { select: { hash: true } } } } },
    });
    if (!(await this.passwords.matches(password, identity?.user.password?.hash)) || !identity)
      throw Error('DENIED');
    await risk.repo.success(attempt.id);
    return identity.userId;
  }
}

@Module({ imports: [AuthModule], controllers: [ModerationController, ModerationDecisionsController] })
export class ModerationModule {}

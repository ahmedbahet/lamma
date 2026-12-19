import { Controller, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { empty, gameId, moderationDone, moderationMutation } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { mutateModerationCase } from './moderation.repository';

@Controller('moderation/cases')
class ModerationController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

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

@Module({ imports: [AuthModule], controllers: [ModerationController] })
export class ModerationModule {}

import { Module, Controller, Get, Post, Req, Res, Inject } from '@nestjs/common';
import { inboxQuery, noticeIntent, empty } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { list, change } from './notifications.repository';
@Controller('notifications')
class NotificationsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get()
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) =>
      list(this.sessions.repo.db, id, validated(inboxQuery, req.query).cursor),
    );
  }
  @Post()
  post(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      const intent = validated(noticeIntent, req.body);
      return this.sessions.repo.db.$transaction((tx) => change(tx, id, intent));
    });
  }
}
@Module({ imports: [AuthModule], controllers: [NotificationsController] })
export class NotificationsModule {}

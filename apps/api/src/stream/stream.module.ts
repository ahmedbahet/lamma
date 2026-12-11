import { Module, Controller, Get, Req, Res, Inject } from '@nestjs/common';
import { syncQuery } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { sync } from './stream.repository';
@Controller('realtime')
class StreamController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get('sync')
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) =>
      sync(this.sessions.repo.db, id, validated(syncQuery, req.query).since),
    );
  }
}
@Module({ imports: [AuthModule], controllers: [StreamController] })
export class StreamModule {}

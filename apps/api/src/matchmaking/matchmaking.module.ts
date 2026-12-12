import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { empty, gameId, matchmakingCancel, matchmakingCreate } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { MatchmakingService } from './matchmaking.service';

@Controller('matchmaking/tickets')
class MatchmakingController {
  constructor(
    @Inject(SessionService) readonly sessions: SessionService,
    @Inject(MatchmakingService) readonly service: MatchmakingService,
  ) {}

  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      return this.service.create(id, validated(matchmakingCreate, req.body));
    });
  }

  @Get(':id')
  read(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      return this.service.read(id, validated(gameId, req.params.id));
    });
  }

  @Post(':id')
  cancel(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      validated(matchmakingCancel, req.body);
      return this.service.cancel(id, validated(gameId, req.params.id));
    });
  }
}

@Module({
  imports: [AuthModule],
  providers: [MatchmakingService],
  controllers: [MatchmakingController],
})
export class MatchmakingModule {}

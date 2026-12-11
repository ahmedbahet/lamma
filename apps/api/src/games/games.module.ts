import { Module, Controller, Get, Post, Req, Res, Inject } from '@nestjs/common';
import { empty, gameId, newRoom, roomIntent, roomReply } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { results, createRoom, roomAction } from './games.repository';
@Controller('rooms')
class RoomsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      const input = validated(newRoom, req.body);
      return this.sessions.repo.db.$transaction((tx) => createRoom(tx, id, input));
    });
  }
  @Get(':id')
  get(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res);
  }
  @Post(':id')
  post(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res);
  }
  private run(req: Request, res: Response) {
    return respond(
      this.sessions,
      req,
      res,
      async (id, guest) => {
        validated(empty, req.query);
        const roomId = validated(gameId, req.params.id);
        const input = validated(roomIntent, req.method === 'GET' ? { op: 'view' } : req.body);
        return roomReply.parse(
          await this.sessions.repo.db.$transaction((tx) =>
            roomAction(tx, id, roomId, input, guest),
          ),
        );
      },
      true,
    );
  }
}
@Controller('matches')
class ResultsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get(':id/results')
  get(@Req() req: Request, @Res() res: Response) {
    return respond(
      this.sessions,
      req,
      res,
      (id, guest) => {
        validated(empty, req.query);
        const matchId = validated(gameId, req.params.id);
        return this.sessions.repo.db.$transaction((tx) => results(tx, id, guest, matchId));
      },
      true,
    );
  }
}
@Module({ imports: [AuthModule], controllers: [RoomsController, ResultsController] })
export class GamesModule {}

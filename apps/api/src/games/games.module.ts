import { randomUUIDv7 } from 'node:crypto';
import { Module, Controller, Get, Header, Post, Req, Res, Inject } from '@nestjs/common';
import {
  empty,
  gameId,
  popularGamesReply,
  newRoom,
  roomIntent,
  roomReply,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { results, createRoom, roomAction, popularGames } from './games.repository';
import { questionImport } from '@lamma/validation';
import { importQuestions } from './questions.repository';
import { guestEntry } from './games.repository';
import { guestIntent, guestReply } from '@lamma/validation';
@Controller('admin/questions')
class QuestionsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Post('import')
  upload(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id, _, sessionId) => {
      validated(empty, req.query);
      const input = validated(questionImport, req.body);
      return this.sessions.repo.db.$transaction((tx) => importQuestions(tx, id, sessionId, input));
    });
  }
}
@Controller('rooms')
class RoomsController {
  @Post('activity')
  activity(@Req() req: Request, @Res() res: Response) {
    return respond(
      this.sessions,
      req,
      res,
      async (id, guest) => {
        validated(empty, req.query);
        const input = validated(roomActivity, req.body);
        await this.sessions.repo.db.$transaction((tx) => recordActivity(tx, id, guest, input));
        return recorded.parse({ recorded: true });
      },
      true,
    );
  }
  @Post('guest')
  guest(@Req() req: Request, @Res() res: Response) {
    return respond(
      this.sessions,
      req,
      res,
      async (id, guest) => {
        validated(empty, req.query);
        const input = validated(guestIntent, req.body);
        return guestReply.parse(
          await this.sessions.repo.db.$transaction((tx) => guestEntry(tx, id, guest, input)),
        );
      },
      true,
    );
  }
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
  @Post(':id/replay')
  replay(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      const matchId = validated(gameId, req.params.id),
        input = validated(replayRequest, req.body);
      return this.sessions.repo.db.$transaction((tx) => replayRoom(tx, id, matchId, input));
    });
  }
  @Get('history')
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      const { cursor } = validated(historyQuery, req.query);
      return this.sessions.repo.db.$transaction((tx) => history(tx, id, cursor));
    });
  }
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
@Controller('games')
class GameCatalogController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get('popular')
  @Header('Cache-Control', 'public, max-age=60')
  async popular() {
    const slugs = await popularGames(this.sessions.repo.db);
    return { requestId: randomUUIDv7(), data: popularGamesReply.parse({ slugs }) };
  }
}
@Module({
  imports: [AuthModule],
  controllers: [RoomsController, ResultsController, QuestionsController, GameCatalogController],
})
export class GamesModule {}
import { roomActivity, recorded } from '@lamma/validation';
import { recordActivity } from './games.repository';
import { replayRequest } from '@lamma/validation';
import { replayRoom } from './games.repository';
import { history } from './games.repository';
import { historyQuery } from '@lamma/validation';

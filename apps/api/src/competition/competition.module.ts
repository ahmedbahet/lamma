import { Controller, Get, Inject, Module, Post, Req, Res, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { empty, leaderboardPage, leaderboardQuery, seasonList } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { battleCreate, battleCreated, battleList, teamIntent, teamList } from '@lamma/validation';
import { createBattle, listBattles, listTeams, manageTeam } from './battles.repository';
import { board, seasons } from './leaderboards.repository';

@Controller('competition')
class CompetitionController implements OnModuleDestroy {
  private readonly redis = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, { lazyConnect: true, commandTimeout: 750, maxRetriesPerRequest: 1 })
    : undefined;

  constructor(@Inject(SessionService) private readonly sessions: SessionService) {
    this.redis?.on('error', () => {});
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }

  @Get('teams')
  teams(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return teamList.parse(await listTeams(this.sessions.repo.db, viewer));
    });
  }

  @Post('teams')
  manageTeam(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const input = validated(teamIntent, req.body);
      return teamList.parse(await this.sessions.repo.db.$transaction((tx) => manageTeam(tx, viewer, input)));
    });
  }

  @Get('battles')
  battles(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return battleList.parse(await this.sessions.repo.db.$transaction((tx) => listBattles(tx, viewer)));
    });
  }

  @Post('battles')
  createBattle(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const input = validated(battleCreate, req.body);
      return battleCreated.parse(await this.sessions.repo.db.$transaction((tx) => createBattle(tx, viewer, input)));
    });
  }

  @Get('seasons')
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return seasonList.parse(await seasons(this.sessions.repo.db, viewer));
    });
  }

  @Get('leaderboard')
  leaderboard(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) =>
      leaderboardPage.parse(await board(this.sessions.repo.db, viewer, validated(leaderboardQuery, req.query), this.redis)),
    );
  }
}

@Module({ imports: [AuthModule], controllers: [CompetitionController] })
export class CompetitionModule {}

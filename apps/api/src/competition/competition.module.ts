import { Controller, Get, Inject, Module, Param, Post, Req, Res, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { empty, leaderboardPage, leaderboardQuery, seasonList } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { battleCreate, battleCreated, battleList, teamIntent, teamList } from '@lamma/validation';
import { createBattle, listBattles, listTeams, manageTeam } from './battles.repository';
import { gameId, tournamentAction, tournamentCreate, tournamentList, tournamentView } from '@lamma/validation';
import { createTournament, listTournaments, manageTournament, viewTournament } from './tournaments.repository';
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

  @Get('tournaments')
  tournaments(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return tournamentList.parse(await listTournaments(this.sessions.repo.db, viewer));
    });
  }

  @Post('tournaments')
  createTournament(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const input = validated(tournamentCreate, req.body);
      return tournamentView.parse(await this.sessions.repo.db.$transaction((tx) => createTournament(tx, viewer, input)));
    });
  }

  @Get('tournaments/:id')
  tournament(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return tournamentView.parse(await viewTournament(this.sessions.repo.db, viewer, validated(gameId, id)));
    });
  }

  @Post('tournaments/:id')
  manageTournament(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    return respond(this.sessions, req, res, async (viewer, _guest, sessionId) => {
      const input = validated(tournamentAction, req.body);
      const tournamentId = validated(gameId, id);
      return tournamentView.parse(await this.sessions.repo.db.$transaction(
        (tx) => manageTournament(tx, viewer, sessionId, tournamentId, input),
        { timeout: 15000 },
      ));
    });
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

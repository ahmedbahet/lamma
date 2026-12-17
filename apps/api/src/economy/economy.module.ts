import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  empty,
  objective,
  objectiveClaim,
  objectiveList,
  pageQuery,
  rewardsView,
  walletBalances,
  walletHistory,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { economyAccess } from './economy.policy';
import { claimObjective, readObjectives } from './objectives.repository';
import { readBalances, readWalletHistory } from './wallet.repository';
import { experience } from './xp.repository';

@Controller('economy')
class EconomyController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Get('wallet/balances')
  balances(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'wallet');
      return walletBalances.parse(await readBalances(db, viewer));
    });
  }

  @Get('wallet/history')
  history(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const query = validated(pageQuery, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'wallet');
      return walletHistory.parse(await readWalletHistory(db, viewer, query));
    });
  }

  @Get('rewards')
  rewards(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'rewards');
      const [progression, achievements] = await Promise.all([
        experience(db, viewer),
        readObjectives(db, viewer, 'ACHIEVEMENT'),
      ]);
      return rewardsView.parse({ experience: progression, ...achievements });
    });
  }

  @Get('missions')
  missions(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'rewards');
      return objectiveList.parse(await readObjectives(db, viewer, 'DAILY'));
    });
  }

  @Post('claims')
  claim(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const input = validated(objectiveClaim, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        await economyAccess(tx, viewer, 'rewards');
        return objective.parse(await claimObjective(tx, viewer, input));
      });
    });
  }
}

@Module({ imports: [AuthModule], controllers: [EconomyController] })
export class EconomyModule {}

import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { discoveryPreferences, discoveryQuery, discoveryResults, empty } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { discover, preferences } from './discovery.repository';
@Controller('discover')
class DiscoveryController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  @Get('users')
  users(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) =>
      discoveryResults.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          discover(tx, id, validated(discoveryQuery, req.query)),
        ),
      ),
    );
  }
  @Get('preferences')
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      return discoveryPreferences.parse(
        await this.sessions.repo.db.$transaction((tx) => preferences(tx, id)),
      );
    });
  }
  @Post('preferences')
  set(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const input = validated(discoveryPreferences, req.body);
      return discoveryPreferences.parse(
        await this.sessions.repo.db.$transaction((tx) => preferences(tx, id, input)),
      );
    });
  }
}
@Module({ imports: [AuthModule], controllers: [DiscoveryController] })
export class DiscoveryModule {}

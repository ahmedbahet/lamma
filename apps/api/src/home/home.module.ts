import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  activityAction,
  activityActionResult,
  activityComments,
  activityPage as page,
  empty,
  homeView,
  activityQuery,
  feedPreference,
  feedSettings,
  storyId,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { feedSettings as preferences } from './feed-preferences.repository';
import { HomeService } from './home.service';
import {
  activityAction as perform,
  activityPage,
  readActivityComments,
} from './activity.repository';

@Controller('home')
class HomeController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(HomeService) private readonly home: HomeService,
  ) {}

  @Get()
  overview(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return homeView.parse(await this.home.overview(viewer));
    });
  }

  @Get('feed-settings')
  feedSettings(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return feedSettings.parse(await preferences(this.sessions.repo.db, viewer));
    });
  }

  @Post('feed-settings')
  updateFeedSettings(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const input = validated(feedPreference, req.body);
      return feedSettings.parse(await preferences(this.sessions.repo.db, viewer, input.mode));
    });
  }

  @Get('activity')
  activity(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) =>
      page.parse(
        await activityPage(this.sessions.repo.db, viewer, validated(activityQuery, req.query)),
      ),
    );
  }

  @Get('activity/:id/comments')
  comments(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return activityComments.parse(
        await readActivityComments(
          this.sessions.repo.db,
          viewer,
          validated(storyId, req.params.id),
        ),
      );
    });
  }

  @Post('activity/:id')
  activityAction(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const id = validated(storyId, req.params.id);
      const input = validated(activityAction, req.body);
      return activityActionResult.parse(
        await this.sessions.repo.db.$transaction((tx) => perform(tx, viewer, id, input)),
      );
    });
  }
}

@Module({ imports: [AuthModule], controllers: [HomeController], providers: [HomeService] })
export class HomeModule {}

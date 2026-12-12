import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  communityCreate,
  communityIntent,
  communityInteraction,
  communityPostCreate,
  communityView,
  communityList,
  communityPosts,
  communityPostDetails,
  communityResult,
  communityRequestList,
  communityInviteList,
  communityReportList,
  communityMemberList,
  communityBanList,
  empty,
  gameId,
  pageQuery,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import * as repo from './communities.repository';
@Controller('communities')
class CommunitiesController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      return communityList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.list(tx, id, query)),
      );
    });
  }
  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const body = validated(communityCreate, req.body);
      return communityView.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.create(tx, id, body)),
      );
    });
  }
  @Get('invites')
  invites(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      return communityInviteList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.invites(tx, id, query)),
      );
    });
  }
  @Get('posts/:id')
  details(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const postId = validated(gameId, req.params.id);
      return communityPostDetails.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.postDetails(tx, id, postId, query)),
      );
    });
  }
  @Post('posts/:id')
  interact(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const postId = validated(gameId, req.params.id);
      const body = validated(communityInteraction, req.body);
      return communityResult.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.interact(tx, id, postId, body)),
      );
    });
  }
  @Get(':id/requests')
  requests(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityRequestList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.requests(tx, id, communityId, query)),
      );
    });
  }
  @Get(':id/reports')
  reports(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityReportList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.reports(tx, id, communityId, query)),
      );
    });
  }
  @Get(':id/members')
  members(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityMemberList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.members(tx, id, communityId, query)),
      );
    });
  }
  @Get(':id/bans')
  bans(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityBanList.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.bans(tx, id, communityId, query)),
      );
    });
  }
  @Get(':id/posts')
  posts(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const query = validated(pageQuery, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityPosts.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.posts(tx, id, communityId, query)),
      );
    });
  }
  @Post(':id/posts')
  post(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const communityId = validated(gameId, req.params.id);
      const body = validated(communityPostCreate, req.body);
      return communityResult.parse(
        await this.sessions.repo.db.$transaction((tx) =>
          repo.createPost(tx, id, communityId, body),
        ),
      );
    });
  }
  @Get(':id')
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const communityId = validated(gameId, req.params.id);
      return communityView.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.get(tx, id, communityId)),
      );
    });
  }
  @Post(':id')
  action(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const communityId = validated(gameId, req.params.id);
      const body = validated(communityIntent, req.body);
      return communityResult.parse(
        await this.sessions.repo.db.$transaction((tx) => repo.action(tx, id, communityId, body)),
      );
    });
  }
}
@Module({ imports: [AuthModule], controllers: [CommunitiesController] })
export class CommunitiesModule {}

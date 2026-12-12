import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  empty,
  friendRequestAction,
  friendRequestCreate,
  friendRequestView,
  friendList,
  blockList,
  requestList,
  gameId,
  pageQuery,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { FriendshipsService } from './friendships.service';
import { RiskRepository } from '../auth/risk.repository';
import { digest } from '../auth/challenge.service';
@Controller('friendships')
class FriendshipsController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(FriendshipsService) private readonly service: FriendshipsService,
  ) {}
  @Get()
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      return friendList.parse(await this.service.friends(id, validated(pageQuery, req.query)));
    });
  }
  @Get('requests')
  requests(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      return requestList.parse(await this.service.requests(id, validated(pageQuery, req.query)));
    });
  }
  @Post('requests')
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id, _guest, sessionId) => {
      validated(empty, req.query);
      const input = validated(friendRequestCreate, req.body);
      const session = await this.sessions.repo.db.session.findUniqueOrThrow({
        where: { id: sessionId },
      });
      await new RiskRepository(this.sessions.repo.db).reserve(session, {
        action: 'friend_request_session',
        subjectHash: digest(sessionId),
        limit: 20,
        deviceLimit: 40,
        windowMs: 86400000,
      });
      return friendRequestView.parse(await this.service.create(id, input));
    });
  }
  @Post('requests/:id')
  update(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      validated(empty, req.query);
      const { action } = validated(friendRequestAction, req.body);
      return friendRequestView.parse(
        await this.service.respond(id, validated(gameId, req.params.id), action),
      );
    });
  }
  @Post(':id/remove')
  remove(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      validated(empty, req.body);
      return this.service.unfriend(id, validated(gameId, req.params.id));
    });
  }
  @Post('blocks/:id')
  block(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      validated(empty, req.body);
      return this.service.block(id, validated(gameId, req.params.id));
    });
  }
  @Get('blocks')
  blocks(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      return blockList.parse(await this.service.blocks(id, validated(pageQuery, req.query)));
    });
  }
  @Post('blocks/:id/remove')
  unblock(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      validated(empty, req.body);
      return this.service.unblock(id, validated(gameId, req.params.id));
    });
  }
}
@Module({
  imports: [AuthModule],
  providers: [FriendshipsService],
  controllers: [FriendshipsController],
})
export class FriendshipsModule {}

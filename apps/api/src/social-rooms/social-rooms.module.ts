import { channel } from 'node:diagnostics_channel';
import { Controller, Get, Inject, Module, Post, Req, Res } from '@nestjs/common';
import {
  empty,
  mediaCredentials,
  pageQuery,
  socialRoomAction,
  socialRoomActionResult,
  socialRoomActivityPage,
  socialRoomGameEntry,
  socialRoomCreate,
  socialRoomDetail,
  socialRoomDone,
  socialRoomId,
  socialRoomInvite,
  socialRoomKey,
  socialRoomPage,
  socialRoomReport,
  socialRoomQuality,
} from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { deliverMediaControl } from '@lamma/livekit/control';
import { configuredLiveKit } from '../livekit/livekit.module';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { moderateRoom } from './moderation.repository';
import { joinRoomGame, readRoomActivity } from './activity.repository';
import {
  activeMember,
  roomContext,
  createRoom,
  inviteToRoom,
  joinRoom,
  listRooms,
  registerRoom,
  reportRoom,
  roomDetail,
} from './social-rooms.repository';

@Controller('social-rooms')
export class SocialRoomsController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  private viewList(req: Request, res: Response, list: 'live' | 'scheduled' | 'history') {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      return socialRoomPage.parse(
        await listRooms(this.sessions.repo.db, actor, validated(pageQuery, req.query), list),
      );
    });
  }

  @Get()
  live(@Req() req: Request, @Res() res: Response) {
    return this.viewList(req, res, 'live');
  }

  @Get('scheduled')
  scheduled(@Req() req: Request, @Res() res: Response) {
    return this.viewList(req, res, 'scheduled');
  }

  @Get('history')
  history(@Req() req: Request, @Res() res: Response) {
    return this.viewList(req, res, 'history');
  }

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      return socialRoomDetail.parse(
        await roomDetail(this.sessions.repo.db, actor, validated(socialRoomId, req.params.id)),
      );
    });
  }

  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const input = validated(socialRoomCreate, req.body);
      return socialRoomKey.parse(
        await this.sessions.repo.db.$transaction((tx) => createRoom(tx, actor, input)),
      );
    });
  }

  @Post(':id/join')
  join(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const media = configuredLiveKit('voice_rooms');
      if (!media) throw Error('NOT_FOUND');
      validated(empty, req.query);
      validated(empty, req.body);
      const id = validated(socialRoomId, req.params.id);
      return mediaCredentials.parse(
        await this.sessions.repo.db.$transaction((tx) => joinRoom(tx, media, actor, id), {
          timeout: 10000,
        }),
      );
    });
  }

  @Post(':id/register')
  async register(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      validated(empty, req.body);
      const id = validated(socialRoomId, req.params.id);
      await this.sessions.repo.db.$transaction((tx) => registerRoom(tx, actor, id));
      return socialRoomDone.parse({ ok: true });
    });
  }

  @Post(':id/invite')
  invite(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const id = validated(socialRoomId, req.params.id);
      const { userId } = validated(socialRoomInvite, req.body);
      await this.sessions.repo.db.$transaction((tx) => inviteToRoom(tx, actor, id, userId));
      return socialRoomDone.parse({ ok: true });
    });
  }

  @Post('quality')
  quality(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const { roomId, peakJitterMs, lossBps } = validated(socialRoomQuality, req.body);
      activeMember(await roomContext(this.sessions.repo.db, actor, roomId));
      channel('lamma.room_audio').publish({ peakJitterMs, lossBps });
      return socialRoomDone.parse({ ok: true });
    });
  }

  @Post(':id/report')
  report(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const { reason } = validated(socialRoomReport, req.body);
      const room = validated(socialRoomId, req.params.id);
      await this.sessions.repo.db.$transaction((tx) =>
        reportRoom(tx, actor, room, reason),
      );
      return socialRoomDone.parse({ ok: true });
    });
  }

  @Post(':id/actions')
  action(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      const media = configuredLiveKit('voice_rooms');
      if (!media) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const id = validated(socialRoomId, req.params.id);
      const input = validated(socialRoomAction, req.body);
      const db = this.sessions.repo.db;
      const result = await db.$transaction((tx) => moderateRoom(tx, actor, id, input));
      if (result.commandId) await deliverMediaControl(db, media, result.commandId);
      return socialRoomActionResult.parse({ ok: true, gameRoomId: result.gameRoomId });
    });
  }

  @Get(':id/activity')
  activity(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      const id = validated(socialRoomId, req.params.id);
      const query = validated(pageQuery, req.query);
      return socialRoomActivityPage.parse(
        await readRoomActivity(this.sessions.repo.db, actor, id, query),
      );
    });
  }

  @Post(':id/games/join')
  joinGame(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      if (!configuredLiveKit('voice_rooms')) throw Error('NOT_FOUND');
      validated(empty, req.query);
      const id = validated(socialRoomId, req.params.id);
      const { activityId } = validated(socialRoomGameEntry, req.body);
      const game = await this.sessions.repo.db.$transaction((tx) =>
        joinRoomGame(tx, actor, id, activityId),
      );
      return socialRoomActionResult.parse({ ok: true, gameRoomId: game.roomId });
    });
  }
}

@Module({ imports: [AuthModule], controllers: [SocialRoomsController] })
export class SocialRoomsModule {}

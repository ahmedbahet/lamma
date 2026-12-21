import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import { deliverMediaControl } from '@lamma/livekit/control';
import {
  datingAccepted,
  datingRoomAction,
  datingRoomCreate,
  empty,
  mediaCredentials,
  pageQuery,
  socialRoomDetail,
  socialRoomId,
  socialRoomKey,
  socialRoomPage,
  socialRoomReport,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { configuredLiveKit } from '../livekit/livekit.module';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { moderateRoom } from '../social-rooms/moderation.repository';
import {
  createRoom,
  eligibleSpeedDating,
  joinRoom,
  listRooms,
  reportRoom,
  roomDetail,
} from '../social-rooms/social-rooms.repository';
import { DatingService } from './dating.service';

@Controller('dating/rooms')
export class DatingRoomsController {
  constructor(
    @Inject(SessionService) readonly sessions: SessionService,
    @Inject(DatingService) readonly dating: DatingService,
  ) {}

  private media() {
    this.dating.requireFeature();
    const media = configuredLiveKit('voice_rooms');
    if (!media) throw Error('NOT_FOUND');
    return media;
  }

  @Get()
  rooms(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      this.media();
      const query = validated(pageQuery, req.query);
      if (!(await eligibleSpeedDating(this.dating.db, id))) throw Error('DENIED');
      return socialRoomPage.parse(await listRooms(this.dating.db, id, query, 'live', 'dating'));
    });
  }

  @Post()
  create(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      this.media();
      validated(empty, req.query);
      const input = validated(datingRoomCreate, req.body);
      return socialRoomKey.parse(
        await this.dating.db.$transaction((tx) =>
          createRoom(tx, id, { ...input, kind: 'SPEED_DATING' }, 'dating'),
        ),
      );
    });
  }

  @Get(':id')
  room(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      this.media();
      validated(empty, req.query);
      return socialRoomDetail.parse(
        await roomDetail(this.dating.db, id, validated(socialRoomId, req.params.id), 'dating'),
      );
    });
  }

  @Post(':id/join')
  join(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const media = this.media();
      validated(empty, req.query);
      validated(empty, req.body);
      const room = validated(socialRoomId, req.params.id);
      return mediaCredentials.parse(
        await this.dating.db.$transaction((tx) => joinRoom(tx, media, id, room, 'dating'), {
          timeout: 10000,
        }),
      );
    });
  }

  @Post(':id/actions')
  actions(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const media = this.media();
      validated(empty, req.query);
      const room = validated(socialRoomId, req.params.id);
      const action = validated(datingRoomAction, req.body);
      const { commandId } = await this.dating.db.$transaction((tx) =>
        moderateRoom(tx, id, room, action, 'dating'),
      );
      if (commandId) await deliverMediaControl(this.dating.db, media, commandId);
      return datingAccepted.parse({ accepted: true });
    });
  }

  @Post(':id/report')
  report(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      this.media();
      validated(empty, req.query);
      const room = validated(socialRoomId, req.params.id);
      const { reason } = validated(socialRoomReport, req.body);
      await this.dating.db.$transaction((tx) => reportRoom(tx, id, room, reason, 'dating'));
      return datingAccepted.parse({ accepted: true });
    });
  }
}

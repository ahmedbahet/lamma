import { Controller, Get, Inject, Post, Put, Req, Res } from '@nestjs/common';
import {
  datingConsent,
  blindDateInput,
  compatibilityInput,
  datingCrushInput,
  datingInteractionInput,
  datingMatchAction,
  datingPhotoQuery,
  datingPreferencesInput,
  datingProfileInput,
  datingUserId,
  empty,
  mockDatingAssurance,
  pageQuery,
} from '@lamma/validation';
import { mediaLimits } from '@lamma/config/media-limits';
import { storage } from '@lamma/config/storage';
import { SessionService } from '../auth/session.service';
import { issue, verify } from '../media/delivery.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { DatingService } from './dating.service';
import { BlindDateService } from './blind-date.service';

@Controller('dating')
export class DatingController {
  constructor(
    @Inject(SessionService) readonly sessions: SessionService,
    @Inject(DatingService) readonly dating: DatingService,
    @Inject(BlindDateService) readonly blindDates: BlindDateService,
  ) {}

  @Get('enrollment')
  enrollment(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.enrollment(id);
    });
  }

  @Put('enrollment')
  consent(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.consent(id, validated(datingConsent, req.body));
    });
  }

  @Post('assurance/mock')
  assure(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      if (this.dating.requireFeature().name !== 'mock') throw Error('NOT_FOUND');
      validated(empty, req.query);
      validated(mockDatingAssurance, req.body);
      return this.dating.assure(id);
    });
  }

  @Get('profile')
  profile(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.profile(id);
    });
  }

  @Put('profile')
  updateProfile(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.profile(id, validated(datingProfileInput, req.body));
    });
  }

  @Get('preferences')
  preferences(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.preferences(id);
    });
  }

  @Put('preferences')
  updatePreferences(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.preferences(id, validated(datingPreferencesInput, req.body));
    });
  }

  @Get('discover')
  discover(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      return this.dating.discover(id, validated(pageQuery, req.query), this.photoLink(id));
    });
  }

  private photoLink(id: string) {
    return (owner: string, asset: string) => {
      const { url } = issue(this.sessions.secret!, id, owner + ':' + asset, 'dating-thumbnail');
      return '/api/v1/dating/photos/' + owner + '/' + asset + url.slice(url.indexOf('?'));
    };
  }

  @Get('compatibility')
  compatibility(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.blindDates.compatibility(id);
    });
  }

  @Put('compatibility')
  updateCompatibility(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.blindDates.compatibility(id, validated(compatibilityInput, req.body));
    });
  }

  @Get('blind-date')
  blindDate(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.blindDates.status(id, this.photoLink(id));
    });
  }

  @Post('blind-date/queue')
  blindDateQueue(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      validated(empty, req.body);
      return this.blindDates.queue(id, this.photoLink(id));
    });
  }

  @Post('blind-date')
  blindDateAction(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.blindDates.act(
        id,
        validated(blindDateInput, req.body),
        this.photoLink(id),
        this.sessions.secret!,
      );
    });
  }

  @Get('photos/:candidateId/:assetId')
  photo(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      this.dating.requireFeature();
      const candidate = validated(datingUserId, req.params.candidateId);
      const asset = validated(datingUserId, req.params.assetId);
      const query = validated(datingPhotoQuery, req.query);
      verify(this.sessions.secret!, id, candidate + ':' + asset, query);
      await this.dating.authorizePhoto(id, candidate, asset);
      const body = await storage().get(
        'media/' + asset + '/thumbnail.webp',
        undefined,
        mediaLimits.photo,
      );
      verify(this.sessions.secret!, id, candidate + ':' + asset, query);
      await this.dating.authorizePhoto(id, candidate, asset);
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.end(body);
    });
  }

  @Post('interactions')
  interact(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.interact(id, validated(datingInteractionInput, req.body));
    });
  }

  @Get('crushes')
  crushes(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.crushes(id);
    });
  }

  @Put('crushes')
  updateCrush(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.updateCrush(
        id,
        validated(datingCrushInput, req.body),
        this.sessions.secret!,
      );
    });
  }

  @Get('matches')
  matches(@Req() req: Request, @Res() res: Response) {
    return this.matchList(req, res, false);
  }

  @Get('likes')
  likes(@Req() req: Request, @Res() res: Response) {
    return this.matchList(req, res, true);
  }

  private matchList(req: Request, res: Response, likesOnly: boolean) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      return this.dating.matches(id, validated(pageQuery, req.query), likesOnly);
    });
  }

  @Post('matches/unmatch')
  unmatch(@Req() req: Request, @Res() res: Response) {
    return this.updateMatch(req, res, true);
  }

  @Post('matches/read')
  readNotice(@Req() req: Request, @Res() res: Response) {
    return this.updateMatch(req, res, false);
  }

  private updateMatch(req: Request, res: Response, close: boolean) {
    return respond(this.sessions, req, res, (id) => {
      this.dating.requireFeature();
      validated(empty, req.query);
      return this.dating.updateMatch(id, validated(datingMatchAction, req.body).matchId, close);
    });
  }
}

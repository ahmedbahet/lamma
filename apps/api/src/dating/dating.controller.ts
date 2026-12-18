import { Controller, Get, Inject, Post, Put, Req, Res } from '@nestjs/common';
import {
  datingConsent,
  datingPreferencesInput,
  datingProfileInput,
  empty,
  mockDatingAssurance,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { DatingService } from './dating.service';

@Controller('dating')
export class DatingController {
  constructor(
    @Inject(SessionService) readonly sessions: SessionService,
    @Inject(DatingService) readonly dating: DatingService,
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
}

import { Controller, Get, Patch, Req, Res, Inject } from '@nestjs/common';
import { empty, handle, profilePatch } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from './private-http';
import { profile } from './profiles.service';
@Controller('profiles')
export class ProfilesController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get(['me', ':username'])
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      return profile(
        this.sessions.repo.db,
        id,
        req.params.username === undefined ? undefined : validated(handle, req.params.username),
      );
    });
  }
  @Patch('me')
  patch(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      const data = validated(profilePatch, req.body);
      return this.sessions.repo.db.$transaction((tx) => profile(tx, id, undefined, data));
    });
  }
}

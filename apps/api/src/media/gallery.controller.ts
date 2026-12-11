import { Controller, Get, Post, Inject, Req, Res } from '@nestjs/common';
import { galleryIntent, handle, empty } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { gallery, manage } from './gallery.repository';
@Controller('gallery')
export class GalleryController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get(':username')
  list(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      return gallery(this.sessions.repo.db, id, validated(handle, req.params.username));
    });
  }
  @Post()
  change(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      const input = validated(galleryIntent, req.body);
      return this.sessions.repo.db.$transaction((tx) => manage(tx, id, input), {
        maxWait: 15000,
        timeout: 15000,
      });
    });
  }
}

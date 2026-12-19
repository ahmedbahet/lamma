import { Controller, Inject, Post, Req, Res } from '@nestjs/common';
import { assetId, directReportInput, empty, handle, profileReportInput } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { gallery } from '../media/gallery.repository';
import { access } from '../profiles/profiles.policy';
import { actor, areFriends, readProfile } from '../profiles/profiles.repository';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { directReport } from './reports.repository';

@Controller()
export class SafetyReportsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Post('profiles/:username/report')
  profile(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      const username = validated(handle, req.params.username);
      const input = validated(profileReportInput, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        const [subject, viewer] = await Promise.all([readProfile(tx, id, username), actor(tx, id)]);
        if (!subject || subject.userId === id || !access(viewer, subject, undefined, await areFriends(tx, id, subject.userId)))
          throw Error('NOT_FOUND');
        return directReport(tx, { ...input, reporterId: id, subjectId: subject.userId });
      });
    });
  }

  @Post('gallery/:username/:assetId/report')
  photo(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (id) => {
      validated(empty, req.query);
      const username = validated(handle, req.params.username);
      const photoId = validated(assetId, req.params.assetId);
      const input = validated(directReportInput, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        const subject = await readProfile(tx, id, username);
        if (!subject || subject.userId === id || !(await gallery(tx, id, username)).some((photo) => photo.assetId === photoId))
          throw Error('NOT_FOUND');
        return directReport(tx, { ...input, source: 'photo', reporterId: id, subjectId: photoId });
      });
    });
  }
}

import { Controller, Get, Post, Req, Res, Inject } from '@nestjs/common';
import { assetStatus, assetId, startUpload, uploadTicket, empty } from '@lamma/validation';
import { storage, sniff, sniffVideo, sniffVoice, fingerprint } from '@lamma/config/storage';
import { mediaLimits } from '@lamma/config/media-limits';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { reserve, owned, finish } from './media.repository';
@Controller('media/uploads')
export class MediaController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Post()
  start(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      const upload = validated(startUpload, req.body);
      const { id, storyOnly, updatedAt } = await this.sessions.repo.db.$transaction((tx) =>
        reserve(tx, owner, upload),
      );
      return uploadTicket.parse({
        id,
        url: await storage().authorize(id, upload.bytes, storyOnly ? updatedAt : undefined),
      });
    });
  }
  @Get(':id')
  get(@Req() req: Request, @Res() res: Response) {
    return this.status(req, res);
  }
  @Post(':id/complete')
  status(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.method === 'GET' ? req.query : req.body);
      const db = this.sessions.repo.db,
        id = validated(assetId, req.params.id);
      let asset = await owned(db, owner, id);
      if (req.method === 'POST' && asset.state === 'UPLOAD_PENDING') {
        const b = await storage().get(
          'quarantine/' + id,
          asset.bytes,
          asset.video ? mediaLimits.video : asset.voice ? mediaLimits.voice : mediaLimits.photo,
        );
        await finish(
          db,
          id,
          asset.video ? sniffVideo(b) : asset.voice ? sniffVoice(b) : sniff(b),
          fingerprint(b),
        );
        asset = await owned(db, owner, id);
      }
      return assetStatus.parse({ id, state: asset.state });
    });
  }
}

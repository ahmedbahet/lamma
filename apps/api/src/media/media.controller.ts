import { Controller, Get, Post, Put, Req, Res, Inject } from '@nestjs/common';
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
      const { id, updatedAt } = await this.sessions.repo.db.$transaction((tx) =>
        reserve(tx, owner, upload),
      );
      return uploadTicket.parse({
        id,
        url: this.sessions.config.WEB_URL.startsWith('https:')
          ? this.sessions.config.WEB_URL + '/api/v1/media/uploads/' + id
          : await storage().authorize(id, upload.bytes, updatedAt),
      });
    });
  }
  @Put(':id')
  upload(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      if (!this.sessions.config.WEB_URL.startsWith('https:')) throw Error('NOT_FOUND');
      const id = validated(assetId, req.params.id);
      const asset = await owned(this.sessions.repo.db, owner, id);
      if (asset.state !== 'UPLOAD_PENDING') throw Error('CONFLICT');
      if (Date.now() - asset.updatedAt.getTime() >= mediaLimits.uploadGrantSeconds * 1000)
        throw Error('DENIED');
      if (
        req.headers['if-none-match'] !== '*' ||
        req.headers['content-length'] !== String(asset.bytes) ||
        req.headers['content-type'] !== 'application/octet-stream' ||
        req.headers['content-encoding'] ||
        req.headers['transfer-encoding'] ||
        asset.bytes < 1 ||
        asset.bytes > mediaLimits.video
      )
        throw Error('INVALID_INPUT');

      // Only this reserved object can be written. Never forward cookies or follow a storage redirect.
      const target = await storage().authorize(id, asset.bytes, asset.updatedAt);
      const options = {
        method: 'PUT',
        headers: { 'content-length': String(asset.bytes), 'if-none-match': '*' },
        body: req as unknown as BodyInit,
        duplex: 'half',
        redirect: 'error',
        signal: AbortSignal.timeout(90000),
      } as const;
      const result = await fetch(target, options);
      await result.body?.cancel();
      if (!result.ok) throw Error(result.status === 412 ? 'CONFLICT' : 'UNAVAILABLE');
      return { ok: true };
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

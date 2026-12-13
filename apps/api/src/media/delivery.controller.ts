import { Controller, Get, Req, Res, Inject } from '@nestjs/common';
import { assetId, deliveryQuery, deliveryLink, deliveryRequest } from '@lamma/validation';
import { storage } from '@lamma/config/storage';
import { mediaLimits } from '@lamma/config/media-limits';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { canRead } from './media.repository';
import { issue, verify } from './delivery.service';
@Controller('media')
export class DeliveryController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}
  @Get('links/:id')
  link(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const id = validated(assetId, req.params.id),
        { variant } = validated(deliveryRequest, req.query);
      const deadline = await canRead(this.sessions.repo.db, viewer, id, variant);
      return deliveryLink.parse(
        issue(this.sessions.secret!, viewer, id, variant, Date.now(), deadline ?? undefined),
      );
    });
  }
  @Get('content/:id')
  content(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const id = validated(assetId, req.params.id),
        query = validated(deliveryQuery, req.query);
      verify(this.sessions.secret!, viewer, id, query);
      await canRead(this.sessions.repo.db, viewer, id, query.variant);
      const video = query.variant === 'video';
      const voice = query.variant === 'voice';
      const extension = video ? '.mp4' : voice ? '.m4a' : '.webp';
      const body = await storage().get(
        'media/' + id + '/' + query.variant + extension,
        undefined,
        video ? mediaLimits.video : voice ? mediaLimits.voice : mediaLimits.photo,
      );
      verify(this.sessions.secret!, viewer, id, query);
      await canRead(this.sessions.repo.db, viewer, id, query.variant);
      res.setHeader('Content-Type', video ? 'video/mp4' : voice ? 'audio/mp4' : 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      if (video || voice) {
        res.setHeader('Accept-Ranges', 'bytes');
        if (req.headers.range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
          const start = match?.[1]
            ? Number(match[1])
            : Math.max(0, body.length - Number(match?.[2]));
          const end =
            match?.[1] && match[2] ? Math.min(Number(match[2]), body.length - 1) : body.length - 1;
          if (!match || !Number.isSafeInteger(start) || start > end) {
            res.statusCode = 416;
            res.setHeader('Content-Range', 'bytes */' + body.length);
            res.end();
            return;
          }
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${body.length}`);
          res.setHeader('Content-Length', end - start + 1);
          res.end(body.subarray(start, end + 1));
          return;
        }
      }
      res.setHeader('Content-Length', body.length);
      res.end(body);
    });
  }
}

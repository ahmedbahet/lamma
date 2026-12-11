import { Controller, Get, Req, Res, Inject } from '@nestjs/common';
import { assetId, deliveryQuery, deliveryLink, deliveryRequest } from '@lamma/validation';
import { storage } from '@lamma/config/storage';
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
      await canRead(this.sessions.repo.db, viewer, id);
      return deliveryLink.parse(issue(this.sessions.secret!, viewer, id, variant));
    });
  }
  @Get('content/:id')
  content(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const id = validated(assetId, req.params.id),
        query = validated(deliveryQuery, req.query);
      verify(this.sessions.secret!, viewer, id, query);
      await canRead(this.sessions.repo.db, viewer, id);
      const body = await storage().get('media/' + id + '/' + query.variant + '.webp');
      verify(this.sessions.secret!, viewer, id, query);
      await canRead(this.sessions.repo.db, viewer, id);
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.end(body);
    });
  }
}

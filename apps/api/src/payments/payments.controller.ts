import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import {
  checkoutSession,
  empty,
  pageQuery,
  paymentCatalog,
  paymentOrder,
  paymentOrderId,
  paymentOrders,
  startCheckout,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { economyAccess } from '../economy/economy.policy';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { listOrders, mockPrices, readOrder, startMockOrder } from './payments.repository';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Get('catalog')
  catalog(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      validated(empty, req.query);
      await economyAccess(this.sessions.repo.db, viewer, 'payments');
      return paymentCatalog.parse({
        items: Object.entries(mockPrices).map(([product, price]) => ({
          product,
          ...price,
          currency: 'EGP',
        })),
      });
    });
  }

  @Post('checkout')
  checkout(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const provider = this.payments.mockProvider();
      const input = validated(startCheckout, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        await economyAccess(tx, viewer, 'payments');
        return checkoutSession.parse(
          await startMockOrder(tx, viewer, input, provider, this.payments.webUrl),
        );
      });
    });
  }

  @Get('orders')
  orders(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      const db = this.sessions.repo.db;
      const query = validated(pageQuery, req.query);
      await economyAccess(db, viewer, 'payments');
      return paymentOrders.parse(await listOrders(db, viewer, query));
    });
  }

  @Get('orders/:id')
  order(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      // Checkout return parameters never enter the payment state machine.
      const id = validated(paymentOrderId, req.params.id);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'payments');
      return paymentOrder.parse(await readOrder(db, viewer, id));
    });
  }
}

import { randomUUIDv7 } from 'node:crypto';
import { Controller, Get, Inject, Post, Req, Res, type RawBodyRequest } from '@nestjs/common';
import {
  apiError,
  checkoutSession,
  billingView,
  changeRenewalInput,
  mockPaymentAction,
  empty,
  pageQuery,
  paymentCatalog,
  paymentOrder,
  paymentOrderId,
  paymentOrders,
  plusAppearanceInput,
  plusStats,
  startCheckout,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { economyAccess } from '../economy/economy.policy';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { listOrders, mockPrices, readOrder, startMockOrder } from './payments.repository';
import { PaymentsService } from './payments.service';
import { recordMockObservation } from './settlement.repository';
import {
  advancedStats,
  changePlusAppearance,
  changeRenewal,
  readPlus,
} from './subscriptions.repository';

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

  @Post('orders/:id/mock')
  simulate(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      const mock = this.payments.mockProvider();
      const id = validated(paymentOrderId, req.params.id);
      const { outcome } = validated(mockPaymentAction, req.body);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'payments');
      const event = await recordMockObservation(db, viewer, id, outcome);
      const { body, signature } = mock.sign(event);
      await this.payments.webhook(db, body, signature);
      return paymentOrder.parse(await readOrder(db, viewer, id));
    });
  }

  @Get('billing')
  billing(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'payments');
      return billingView.parse(await readPlus(db, viewer));
    });
  }

  @Post('billing/renewal')
  renewal(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      const input = validated(changeRenewalInput, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        await economyAccess(tx, viewer, 'payments');
        await changeRenewal(tx, viewer, input);
        return billingView.parse(await readPlus(tx, viewer));
      });
    });
  }

  @Post('billing/appearance')
  appearance(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      const { enabled } = validated(plusAppearanceInput, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        await economyAccess(tx, viewer, 'payments');
        await changePlusAppearance(tx, viewer, enabled);
        return billingView.parse(await readPlus(tx, viewer));
      });
    });
  }

  @Get('billing/stats')
  stats(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      this.payments.mockProvider();
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      await economyAccess(db, viewer, 'payments');
      return plusStats.parse(await advancedStats(db, viewer));
    });
  }
}

@Controller('webhooks/mock-payments')
export class MockPaymentWebhookController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Post()
  async receive(@Req() req: RawBodyRequest<Request>, @Res() res: Response) {
    const requestId = randomUUIDv7();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    try {
      await this.payments.webhook(
        this.sessions.repo.db,
        req.rawBody,
        req.headers['x-mock-signature'],
      );
      res.statusCode = 200;
      res.end(JSON.stringify({ requestId, data: { accepted: true } }));
    } catch (error) {
      const status = {
        DENIED: 403,
        INVALID_INPUT: 400,
        NOT_FOUND: 404,
        IDEMPOTENCY_CONFLICT: 409,
        CONFLICT: 409,
      };
      const key = error instanceof Error ? error.message : '';
      const code = Object.hasOwn(status, key) ? (key as keyof typeof status) : 'UNAVAILABLE';
      res.statusCode = code === 'UNAVAILABLE' ? 503 : status[code];
      res.end(
        JSON.stringify(apiError.parse({ requestId, error: { code, messageKey: 'auth.DENIED' } })),
      );
    }
  }
}

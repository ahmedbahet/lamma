import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MockPaymentWebhookController, PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [AuthModule],
  controllers: [PaymentsController, MockPaymentWebhookController],
  providers: [PaymentsService],
})
export class PaymentsModule {}

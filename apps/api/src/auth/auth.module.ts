import { Module } from '@nestjs/common';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { AuthController, WebhookController } from './auth.controller';
@Module({
  controllers: [AuthController, WebhookController],
  exports: [SessionService],
  providers: [
    AuthRepository,
    {
      provide: AuthService,
      inject: [AuthRepository],
      useFactory: (repo: AuthRepository) => new AuthService(repo),
    },
    {
      provide: SessionService,
      inject: [AuthRepository],
      useFactory: (repo: AuthRepository) => new SessionService(repo),
    },
  ],
})
export class AuthModule {}

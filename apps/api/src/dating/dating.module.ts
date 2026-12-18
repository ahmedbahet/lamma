import { Module } from '@nestjs/common';
import { environment } from '@lamma/config';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { MockAgeAssuranceProvider } from './age-assurance';
import { DatingController } from './dating.controller';
import { DatingService } from './dating.service';
import { BlindDateService } from './blind-date.service';

@Module({
  imports: [AuthModule],
  controllers: [DatingController],
  providers: [
    BlindDateService,
    {
      provide: DatingService,
      inject: [SessionService],
      useFactory: (sessions: SessionService) => {
        const config = environment('api');
        const provider =
          config.AGE_ASSURANCE_PROVIDER === 'mock'
            ? new MockAgeAssuranceProvider(config.NODE_ENV)
            : null;
        return new DatingService(sessions.repo.db, provider);
      },
    },
  ],
})
export class DatingModule {}

import { phoneKeys } from './auth/phone';
import type { ServerResponse, IncomingMessage } from 'node:http';
import { AdminModule } from './admin/admin.module';
import { CompetitionModule } from './competition/competition.module';
import { EconomyModule } from './economy/economy.module';
import { PaymentsModule } from './payments/payments.module';
import { DatingModule } from './dating/dating.module';
import { MatchmakingModule } from './matchmaking/matchmaking.module';
import { FriendshipsModule } from './friendships/friendships.module';
import { MessagingModule } from './messaging/messaging.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { CommunitiesModule } from './communities/communities.module';
import { SearchModule } from './search/search.module';
import { GamesModule } from './games/games.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StreamModule } from './stream/stream.module';
import { HomeModule } from './home/home.module';
import { LiveKitModule } from './livekit/livekit.module';
import { SocialRoomsModule } from './social-rooms/social-rooms.module';
import { CallsModule } from './calls/calls.module';
import { StoriesModule } from './stories/stories.module';
import { MediaModule } from './media/media.module';
import { ProfilesModule } from './profiles/profiles.module';
import { ModerationModule } from './safety/moderation.module';
import { SupportModule } from './support/support.module';
import { SettingsModule } from './settings/settings.module';
import { healthResponse } from '@lamma/validation';
import 'reflect-metadata';
import { AuthModule } from './auth/auth.module';
import { Controller, Get, Header, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { bindHost, environment } from '@lamma/config';
@Controller()
class HealthController {
  @Get('health')
  @Header('Cache-Control', 'no-store')
  health() {
    return healthResponse.parse({ status: 'ok', service: 'api' });
  }
}
@Module({
  controllers: [HealthController],
  imports: [
    AdminModule,
    GamesModule,
    FriendshipsModule,
    MessagingModule,
    DiscoveryModule,
    CommunitiesModule,
    SearchModule,
    MatchmakingModule,
    CompetitionModule,
    EconomyModule,
    PaymentsModule,
    DatingModule,
    AuthModule,
    ProfilesModule,
    ModerationModule,
    SupportModule,
    SettingsModule,
    MediaModule,
    StoriesModule,
    HomeModule,
    LiveKitModule,
    SocialRoomsModule,
    CallsModule,
    StreamModule,
    NotificationsModule,
  ],
})
class ApiModule {}
export async function createApi() {
  if(process.env.NODE_ENV === 'production') phoneKeys();
  const app = await NestFactory.create<NestExpressApplication>(ApiModule, {
    rawBody: true,
    logger: ['error', 'warn'],
  });
  app.disable('x-powered-by');
  app.use((_req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('Referrer-Policy','no-referrer');
    next();
  });
  app.useBodyParser('json', { type: ['application/json', 'application/webhook+json'] });
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  return app;
}
if (process.argv[1]?.replaceAll('\\', '/').match(/\/api\/src\/main\.(ts|js)$/)) {
  const { port } = environment('api');
  await (await createApi()).listen(port, bindHost());
}

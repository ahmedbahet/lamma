import {
  Controller,
  ForbiddenException,
  Header,
  HttpCode,
  Inject,
  Module,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { environment, featureEnabled, liveKitConfig } from '@lamma/config';
import { LiveKit } from '@lamma/livekit';
import { randomUUIDv7 } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { LiveKitRepository } from './livekit.repository';

export function configuredLiveKit(feature?: 'calls' | 'voice_rooms') {
  const env = environment('api');
  if (feature && !featureEnabled(feature, env)) return null;
  const config = liveKitConfig(env);
  return config ? new LiveKit(config) : null;
}

@Controller('webhooks/livekit')
class LiveKitWebhookController {
  constructor(@Inject(LiveKitRepository) private readonly repo: LiveKitRepository) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async receive(@Req() req: RawBodyRequest<IncomingMessage>) {
    const media = configuredLiveKit();
    const signature = req.headers.authorization;
    if (!media || !req.rawBody || !signature) throw new ForbiddenException();

    const event = await media.receive(req.rawBody, signature).catch(() => {
      throw new ForbiddenException();
    });
    if (!event.id || event.id.length > 128 || !event.event) throw new ForbiddenException();

    await this.repo.record(event.id);
    return { data: { ok: true }, requestId: randomUUIDv7() };
  }
}

@Module({ controllers: [LiveKitWebhookController], providers: [LiveKitRepository] })
export class LiveKitModule {}

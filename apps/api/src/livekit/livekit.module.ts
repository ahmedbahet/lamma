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
import { environment, productionDefaults } from '@lamma/config';
import { LiveKit } from '@lamma/livekit';
import { randomUUIDv7 } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { LiveKitRepository } from './livekit.repository';

export function configuredLiveKit() {
  const config = environment('api');
  if (
    config.NODE_ENV === 'production' &&
    !productionDefaults.calls &&
    !productionDefaults.voice_rooms
  ) {
    return null;
  }
  return new LiveKit({
    apiUrl: config.LIVEKIT_API_URL ?? 'http://127.0.0.1:7880',
    socketUrl: config.LIVEKIT_URL ?? 'ws://127.0.0.1:7880',
    key: config.LIVEKIT_API_KEY || 'devkey',
    secret: config.LIVEKIT_API_SECRET || 'secret',
  });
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

import { Controller, Get, Inject, Module, Patch, Req, Res } from '@nestjs/common';
import { allows } from '@lamma/permissions';
import { empty, interactionSettingsPatch } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { AuthModule } from '../auth/auth.module';
import { DatingModule } from '../dating/dating.module';
import { actor } from '../profiles/profiles.repository';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { getInteractionSettings, saveInteractionSettings } from './interaction-settings.repository';
import { PrivacyRightsController } from './privacy-rights.controller';

@Controller('settings/interactions')
class InteractionSettingsController {
  constructor(@Inject(SessionService) readonly sessions: SessionService) {}

  @Get()
  read(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (userId) => {
      validated(empty, req.query);
      const db = this.sessions.repo.db;
      if (!allows(await actor(db, userId), 'edit', { ownerId: userId, blocked: false })) throw Error('DENIED');
      return getInteractionSettings(db, userId);
    });
  }

  @Patch()
  patch(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, (userId) => {
      validated(empty, req.query);
      const input = validated(interactionSettingsPatch, req.body);
      return this.sessions.repo.db.$transaction(async (tx) => {
        if (!allows(await actor(tx, userId), 'edit', { ownerId: userId, blocked: false })) throw Error('DENIED');
        return saveInteractionSettings(tx, userId, input);
      });
    });
  }
}

@Module({ imports: [AuthModule, DatingModule], controllers: [InteractionSettingsController, PrivacyRightsController] })
export class SettingsModule {}

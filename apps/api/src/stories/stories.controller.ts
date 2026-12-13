import { Controller, Get, Inject, Req, Res } from '@nestjs/common';
import { empty, storyId } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { readStory } from './stories.repository';

@Controller('stories')
export class StoriesController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const id = validated(storyId, req.params.id);
      return (await readStory(this.sessions.repo.db, viewer, id)).card;
    });
  }
}

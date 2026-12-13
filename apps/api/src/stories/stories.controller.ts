import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import { empty, pageQuery, storyDone, storyId, storyPage } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { archive, deleteStory, readStory } from './stories.repository';

@Controller('stories')
export class StoriesController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Get('archive')
  archive(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) =>
      storyPage.parse(await archive(this.sessions.repo.db, owner, validated(pageQuery, req.query))),
    );
  }

  @Post(':id/delete')
  remove(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      validated(empty, req.body);
      await deleteStory(this.sessions.repo.db, owner, validated(storyId, req.params.id));
      return storyDone.parse({ ok: true });
    });
  }

  @Get(':id')
  detail(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const id = validated(storyId, req.params.id);
      return (await readStory(this.sessions.repo.db, viewer, id)).card;
    });
  }
}

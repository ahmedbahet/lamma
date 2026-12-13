import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import {
  storyAction,
  storyActionResult,
  storyTargets,
  storyIds,
  storyInsightsView,
  closeFriendIntent,
  closeFriends,
  empty,
  pageQuery,
  storyDone,
  storyId,
  storyKey,
  storyPage,
  storyPublish,
} from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { closeFriendIds, publishStory, setCloseFriend, stickerTargets } from './publish.repository';
import { interactWithStory, storyInsights } from './interactions.repository';
import { storySequence } from './story-sequence.repository';
import { archive, deleteStory, readStory } from './stories.repository';

@Controller('stories')
export class StoriesController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Post()
  publish(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      const input = validated(storyPublish, req.body);
      return storyKey.parse(
        await this.sessions.repo.db.$transaction((tx) => publishStory(tx, owner, input)),
      );
    });
  }

  @Get('sticker-targets')
  stickerTargets(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      return storyTargets.parse(await stickerTargets(this.sessions.repo.db, owner));
    });
  }

  @Get('close-friends')
  closeFriends(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      return closeFriends.parse(await closeFriendIds(this.sessions.repo.db, owner));
    });
  }

  @Post('close-friends')
  changeCloseFriends(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      const { userId, enabled } = validated(closeFriendIntent, req.body);
      await this.sessions.repo.db.$transaction((tx) => setCloseFriend(tx, owner, userId, enabled));
      return storyDone.parse({ ok: true });
    });
  }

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

  @Post(':id/actions')
  actions(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      const id = validated(storyId, req.params.id);
      const input = validated(storyAction, req.body);
      return storyActionResult.parse(
        await this.sessions.repo.db.$transaction((tx) => interactWithStory(tx, viewer, id, input)),
      );
    });
  }

  @Get(':id/insights')
  insights(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (owner) => {
      validated(empty, req.query);
      return storyInsightsView.parse(
        await storyInsights(this.sessions.repo.db, owner, validated(storyId, req.params.id)),
      );
    });
  }

  @Get(':id/sequence')
  sequence(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (viewer) => {
      validated(empty, req.query);
      return storyIds.parse(
        await storySequence(this.sessions.repo.db, viewer, validated(storyId, req.params.id)),
      );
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

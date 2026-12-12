import { Controller, Get, Inject, Module, Req, Res } from '@nestjs/common';
import { searchQuery, searchResults } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { search } from './search.repository';
@Controller('search')
class SearchController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  @Get()
  get(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (id) => {
      const input = validated(searchQuery, req.query);
      return searchResults.parse(
        await this.sessions.repo.db.$transaction((tx) => search(tx, id, input)),
      );
    });
  }
}
@Module({ imports: [AuthModule], controllers: [SearchController] })
export class SearchModule {}

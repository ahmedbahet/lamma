import { Controller, Inject, Module, Post, Req, Res } from '@nestjs/common';
import { chatId, empty, messageAck, messageSend } from '@lamma/validation';
import { AuthModule } from '../auth/auth.module';
import { SessionService } from '../auth/session.service';
import { respond, validated, type Request, type Response } from '../profiles/private-http';
import { sendMessage } from './messaging.repository';

@Controller('chats')
class MessagingController {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  @Post(':id/messages')
  send(@Req() req: Request, @Res() res: Response) {
    return respond(this.sessions, req, res, async (actor) => {
      validated(empty, req.query);
      const id = validated(chatId, req.params.id);
      const input = validated(messageSend, req.body);
      const ack = await this.sessions.repo.db.$transaction((tx) =>
        sendMessage(tx, actor, id, input),
      );
      return messageAck.parse(ack);
    });
  }
}

@Module({ imports: [AuthModule], controllers: [MessagingController] })
export class MessagingModule {}

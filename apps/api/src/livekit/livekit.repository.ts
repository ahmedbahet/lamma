import { Injectable } from '@nestjs/common';
import { database } from '@lamma/database';

@Injectable()
export class LiveKitRepository {
  async record(eventId: string) {
    const db = database();
    try {
      await db.webhookReceipt.createMany({
        data: [{ provider: 'livekit', messageId: eventId }],
        skipDuplicates: true,
      });
    } finally {
      await db.$disconnect();
    }
  }
}

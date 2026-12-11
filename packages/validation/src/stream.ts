import { z } from 'zod';
import { durableEvent } from '@lamma/event-contracts';
import { operation } from './profiles';
export const syncQuery = z.strictObject({
  since: z
    .string()
    .regex(/^(0|[1-9]\d{0,9})$/)
    .transform(Number)
    .pipe(z.int().max(2147483647)),
});
export const syncPage = z.strictObject({
  events: z.array(durableEvent).max(50),
  nextCursor: z.number().int().positive().nullable(),
});
export const streamPaths = {
  '/api/v1/realtime/sync': {
    get: {
      ...operation('syncEvents', syncPage),
      parameters: [
        {
          name: 'since',
          in: 'query',
          required: true,
          schema: { type: 'integer', minimum: 0, maximum: 2147483647 },
        },
      ],
    },
  },
};

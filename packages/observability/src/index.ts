import { z } from 'zod';
// Only fixed event codes and non-content operational fields may reach a log sink.
const metadata = z.object({
  requestId: z.uuidv7().optional(),
  eventId: z.uuidv7().optional(),
  attempt: z.int().nonnegative().optional(),
});
const codes = z.enum([
  'worker_started',
  'publish_failed',
  'job_failed',
  'worker_failed',
  'worker_stopped',
]);
export function log(
  code: z.infer<typeof codes>,
  fields: unknown = {},
  sink: (s: string) => void = console.info,
) {
  const safe = metadata.safeParse(fields);
  sink(JSON.stringify({ code: codes.parse(code), ...(safe.success ? safe.data : {}) }));
}

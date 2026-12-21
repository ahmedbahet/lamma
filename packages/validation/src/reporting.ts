import { z } from 'zod';

// Legacy reasons remain accepted for existing clients.
export const reportReason = z.enum([
  'harassment',
  'threats',
  'impersonation',
  'scam',
  'spam',
  'sexual_harassment',
  'suspected_underage',
  'prohibited_media',
  'dangerous_behavior',
  'privacy_violation',
  'hate_or_abuse',
  'cheating',
  'unsafe',
  'other',
]);

export const directReportInput = z.strictObject({
  requestId: z.uuidv7(),
  reason: reportReason,
});
export const profileReportInput = directReportInput.extend({
  source: z.enum(['profile', 'account']),
});
export const directReportDone = z.strictObject({ ok: z.literal(true) });
export type DirectReportInput = z.input<typeof directReportInput>;
export type ProfileReportInput = z.input<typeof profileReportInput>;

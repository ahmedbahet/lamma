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

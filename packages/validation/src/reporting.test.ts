import { describe, expect, it } from 'vitest';
import { messageReport } from './messaging';
import { socialRoomReport } from './social-rooms';
import { storyAction } from './stories';

describe('report categories', () => {
  it('accepts each specified category and legacy reasons at existing entry points', () => {
    const reasons = [
      'harassment', 'threats', 'impersonation', 'scam', 'spam', 'sexual_harassment',
      'suspected_underage', 'prohibited_media', 'dangerous_behavior', 'privacy_violation',
      'hate_or_abuse', 'cheating', 'unsafe', 'other',
    ];
    for (const reason of reasons) {
      expect(messageReport.safeParse({ reason }).success).toBe(true);
      expect(socialRoomReport.safeParse({ reason }).success).toBe(true);
      expect(storyAction.safeParse({ op: 'report', reason }).success).toBe(true);
    }
  });

  it('rejects unknown categories', () => {
    expect(messageReport.safeParse({ reason: 'unknown' }).success).toBe(false);
    expect(socialRoomReport.safeParse({ reason: 'unknown' }).success).toBe(false);
    expect(storyAction.safeParse({ op: 'report', reason: 'unknown' }).success).toBe(false);
  });
});

import { expect, it } from 'vitest';
import { nextModerationState, requireModerationAccess } from './moderation-policy';

it('requires triage and review before a decision and reopens an appeal for review', () => {
  expect(() => nextModerationState('SUBMITTED', 'resolve')).toThrow('CONFLICT');
  expect(nextModerationState('SUBMITTED', 'triage')).toBe('TRIAGED');
  expect(nextModerationState('TRIAGED', 'assign')).toBe('UNDER_REVIEW');
  expect(nextModerationState('UNDER_REVIEW', 'resolve')).toBe('RESOLVED');
  expect(nextModerationState('RESOLVED', 'appeal')).toBe('APPEALED');
  expect(nextModerationState('APPEALED', 'assign')).toBe('UNDER_REVIEW');
});

it('requires an active session and fresh moderator MFA', () => {
  const actor = { id: 'staff', state: 'ACTIVE' as const, restrictedFeatures: [] };
  const now = new Date('2026-12-01T00:15:00Z');
  const grant = { role: 'moderator' as const, mfaAt: new Date('2026-12-01T00:10:00Z') };
  expect(() => requireModerationAccess(actor, grant, true, 'case', now)).not.toThrow();
  expect(() => requireModerationAccess(actor, grant, false, 'case', now)).toThrow('DENIED');
  expect(() => requireModerationAccess(actor, { ...grant, mfaAt: new Date(0) }, true, 'case', now)).toThrow('DENIED');
  expect(() => requireModerationAccess(actor, null, true, 'case', now)).toThrow('DENIED');
});

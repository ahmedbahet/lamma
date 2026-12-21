export const staffSections = [
  'overview',
  'users',
  'moderation',
  'games',
  'questions',
  'communities',
  'rooms',
  'dating',
  'tournaments',
  'economy',
  'payments',
  'subscriptions',
  'campaigns',
  'support',
  'analytics',
  'infrastructure',
  'authentication',
  'configuration',
  'flags',
  'audit',
  'staff',
] as const;
export type StaffSection = (typeof staffSections)[number];
export const staffRoles = [
  'owner',
  'admin',
  'moderator',
  'games',
  'support',
  'finance',
  'analyst',
  'devops',
] as const;
export type StaffRole = (typeof staffRoles)[number];
type Scope = 'manage' | 'assigned' | 'summary' | 'game' | 'read';
const matrix: Record<StaffRole, Partial<Record<StaffSection, Scope>>> = {
  owner: Object.fromEntries(staffSections.map((s) => [s, 'manage'])),
  admin: {
    overview: 'summary',
    users: 'manage',
    moderation: 'summary',
    games: 'manage',
    questions: 'manage',
    communities: 'manage',
    rooms: 'manage',
    tournaments: 'manage',
    economy: 'read',
    payments: 'summary',
    subscriptions: 'summary',
    campaigns: 'manage',
    support: 'summary',
    analytics: 'summary',
    infrastructure: 'summary',
    authentication: 'summary',
    configuration: 'read',
    flags: 'read',
  },
  moderator: {
    users: 'assigned',
    moderation: 'assigned',
    communities: 'read',
    rooms: 'manage',
    dating: 'assigned',
  },
  games: { games: 'manage', questions: 'manage', tournaments: 'manage', moderation: 'game' },
  support: {
    users: 'assigned',
    support: 'assigned',
    payments: 'assigned',
    subscriptions: 'assigned',
  },
  finance: { payments: 'manage', subscriptions: 'manage', economy: 'manage', users: 'summary' },
  analyst: { overview: 'summary', analytics: 'summary' },
  devops: {
    infrastructure: 'manage',
    authentication: 'manage',
    configuration: 'read',
    flags: 'read',
  },
};
export function staffScope(role: string, section: string): Scope | undefined {
  if (!staffRoles.some((r) => r === role) || !staffSections.some((s) => s === section)) return;
  return matrix[role as StaffRole][section as StaffSection];
}
export function mayManage(role: string, section: string) {
  return staffScope(role, section) === 'manage';
}

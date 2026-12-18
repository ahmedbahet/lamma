export const datingTabs = [
  'discover',
  'likes',
  'matches',
  'crushes',
  'blind-date',
  'compatibility',
  'profile',
  'preferences',
  'rooms',
] as const;
export type DatingTab = (typeof datingTabs)[number];
export type DatingRoute = DatingTab | 'dating' | 'onboarding';

export function isDatingRoute(value?: string): value is DatingTab | 'onboarding' {
  return value === 'onboarding' || datingTabs.some((tab) => tab === value);
}

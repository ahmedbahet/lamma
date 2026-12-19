export const sections = [
  'account', 'security', 'profile', 'gallery', 'stories', 'friends', 'messages', 'calls', 'dating',
  'rooms', 'notifications', 'appearance', 'language', 'accessibility', 'data-saver', 'purchases',
  'blocked-accounts', 'privacy-rights', 'support', 'legal',
] as const;
export type SettingsSection = (typeof sections)[number];

export function isSettingsSection(value: string): value is SettingsSection {
  return sections.some((section) => section === value);
}

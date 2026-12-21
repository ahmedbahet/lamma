'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { load, settingsCopy } from '@lamma/localization';
import { Card } from '@lamma/ui';
import { LocaleContext, ShellPreferences } from '../shell';
import { SocialPage } from '../social/page';
import { sections, type SettingsSection as Section } from './sections';
import { AccountControls } from './account-controls';
import { MessageControls } from './message-controls';
import { InteractionControls } from './interaction-controls';
import { DeviceControls } from './device-controls';
import { PrivacyControls } from './privacy-controls';
type CopyKey = keyof typeof settingsCopy.en;
const destinations: Partial<Record<Section, readonly (readonly [string, CopyKey])[]>> = {
  account: [['/profile/edit', 'editProfile']],
  security: [['/settings/sessions', 'devices'], ['/forgot-password', 'recovery']],
  profile: [['/profile/edit', 'editProfile']],
  gallery: [['/profile/gallery', 'gallery']],
  stories: [['/stories/archive', 'archive'], ['/stories/create', 'createStory']],
  friends: [['/friends/requests', 'requests'], ['/profile/edit#profile-visibility', 'friendsVisibility'], ['/settings/blocked-accounts', 'blocked-accounts']],
  messages: [['/chats/requests', 'messageRequests'], ['/profile/edit#profile-visibility', 'lastSeen']],
  calls: [['/calls/history', 'history']],
  dating: [['/dating/preferences', 'datingSettings'], ['/dating/profile', 'profile']],
  rooms: [['/rooms/history', 'myRooms']],
  notifications: [['/notifications', 'preferences']],
  purchases: [['/orders', 'orders'], ['/billing', 'billing']],
  'privacy-rights': [['/profile/edit', 'correct']],
};

const controlStyle = 'flex min-h-11 items-center underline';

export function SettingsPage({ section, dating = false, calls = false, rooms = false, mockPhone = false, mockEmail = false, canRequestDeletion = false }: {
  section?: Section; dating?: boolean; calls?: boolean; rooms?: boolean; mockPhone?: boolean; mockEmail?: boolean; canRequestDeletion?: boolean;
}) {
  const locale = useContext(LocaleContext);
  const prefs = useContext(ShellPreferences);
  const c = settingsCopy[locale];
  const { t } = load(locale);
  const enabled = section !== 'dating' || dating;
  const links = enabled && (section !== 'calls' || calls) && (section !== 'rooms' || rooms) && section
    ? destinations[section] : undefined;
  if (!section) return <Card><h1>{c.title}</h1>
    <div role="navigation" aria-label={c.title}>
      {sections.map((key) => <Link key={key} className={controlStyle} href={'/settings/' + key}>{c[key]}</Link>)}
    </div>
  </Card>;

  return <>
    <Link className={controlStyle} href="/settings">{c.title}</Link>
    {section === 'blocked-accounts' ? <SocialPage screen="blocked" /> : <Card>
      <h1>{c[section]}</h1>
      {links?.map(([href, key]) => <Link key={href} className={controlStyle} href={href}>{c[key]}</Link>)}
      {section === 'account' && <AccountControls mockPhone={mockPhone} mockEmail={mockEmail} />}
      {section === 'messages' && <MessageControls />}
      {(section === 'friends' || section === 'messages' || (section === 'calls' && calls) ||
        (section === 'rooms' && rooms)) && <InteractionControls screen={section} />}
      {section === 'calls' && calls && <DeviceControls scope="call" />}
      {section === 'rooms' && rooms && <DeviceControls scope="room" />}
      {section === 'appearance' && prefs && <label>
        {c.appearance}
        <select className="min-h-11" value={prefs.mode} onChange={(event) => prefs.setTheme(event.target.value)}>
          {(['dark', 'light', 'system'] as const).map((key) => <option key={key} value={key}>{t(key)}</option>)}
        </select>
      </label>}
      {section === 'language' && prefs && <label>
        {c.language}
        <select className="min-h-11" value={locale} onChange={(event) => prefs.setLocale(event.target.value === 'en' ? 'en' : 'ar-EG')}>
          <option value="ar-EG">{c.arabic}</option><option value="en">{c.english}</option>
        </select>
      </label>}
      {section === 'accessibility' && prefs && <>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={prefs.reduceMotion} onChange={(event) => prefs.setReduceMotion(event.target.checked)} />
          {c.reduceMotion}
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={prefs.largeText} onChange={(event) => prefs.setLargeText(event.target.checked)} />
          {c.largeText}
        </label>
      </>}
      {section === 'data-saver' && prefs && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={prefs.dataSaver} onChange={(event) => prefs.setDataSaver(event.target.checked)} />
        {c.saveData}
      </label>}
      {section === 'legal' && <p>{c.legalPending}</p>}
      {section === 'privacy-rights' && <PrivacyControls canRequestDeletion={canRequestDeletion} />}
      {!links && !['appearance', 'language', 'accessibility', 'data-saver', 'legal', 'privacy-rights'].includes(section) && <p>{c.unavailable}</p>}
    </Card>}
  </>;
}

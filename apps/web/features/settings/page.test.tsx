import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { settingsCopy } from '@lamma/localization';
import { LocaleContext, ShellPreferences } from '../shell';
import { SettingsPage } from './page';
import { sections } from './sections';

it.each(['ar-EG', 'en'] as const)('lists every settings route in %s', (locale) => {
  const markup = renderToStaticMarkup(<LocaleContext.Provider value={locale}>
    <SettingsPage />
  </LocaleContext.Provider>);
  for (const section of sections) {
    expect(markup).toContain('href="/settings/' + section + '"');
    expect(markup).toContain(settingsCopy[locale][section]);
  }
});

it('links to dating preferences only when the feature is enabled', () => {
  expect(renderToStaticMarkup(<SettingsPage section="dating" />)).not.toContain('/dating/preferences');
  expect(renderToStaticMarkup(<SettingsPage section="dating" dating />)).toContain('/dating/preferences');
});

it('offers username changes with a password and only shows test contact controls when enabled', () => {
  const normal = renderToStaticMarkup(<SettingsPage section="account" />);
  const mocked = renderToStaticMarkup(<SettingsPage section="account" mockPhone mockEmail />);
  const copy = settingsCopy['ar-EG'];
  expect(normal).toContain(copy.changeUsername);
  expect(normal.toLowerCase()).toContain('autocomplete="current-password"');
  expect(normal).not.toContain(copy.changeTestPhone);
  expect(normal).not.toContain(copy.testEmail);
  expect(mocked).toContain(copy.changeTestPhone);
  expect(mocked).toContain(copy.testEmail);
});

it('locates existing conversation and presence controls under message settings', () => {
  const markup = renderToStaticMarkup(<SettingsPage section="messages" />);
  expect(markup).toContain(settingsCopy['ar-EG'].messageReceipts);
  expect(markup).toContain('/profile/edit#profile-visibility');
  expect(markup).toContain('/chats/requests');
});

it('shows device controls only for enabled call and voice-room features', () => {
  const label = settingsCopy['ar-EG'].listDevices;
  expect(renderToStaticMarkup(<SettingsPage section="calls" />)).not.toContain(label);
  expect(renderToStaticMarkup(<SettingsPage section="calls" calls />)).toContain(label);
  expect(renderToStaticMarkup(<SettingsPage section="rooms" rooms />)).toContain(label);
});

it('reflects the saved data and accessibility settings', () => {
  const render = (section: 'data-saver' | 'accessibility') => renderToStaticMarkup(
    <ShellPreferences.Provider value={{
      mode: 'dark', setTheme() {}, setLocale() {}, reduceMotion: true, largeText: true, dataSaver: true,
      setReduceMotion() {}, setLargeText() {}, setDataSaver() {},
    }}>
      <SettingsPage section={section} />
    </ShellPreferences.Provider>,
  );
  expect(render('data-saver')).toContain(settingsCopy['ar-EG'].saveData);
  expect(render('data-saver').match(/checked=""/g)).toHaveLength(1);
  expect(render('accessibility').match(/checked=""/g)).toHaveLength(2);
});

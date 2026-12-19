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

import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { AccountPage, type Screen } from './account';
import { load } from '@lamma/localization';
it('renders localized loading states without exposing a form before bootstrap', () => {
  for (const locale of ['ar-EG', 'en'] as const)
    for (const screen of [
      'welcome',
      'login',
      'register',
      'verify',
      'forgotTitle',
      'reset',
      'onboarding',
      'sessions',
    ] as Screen[]) {
      const html = renderToStaticMarkup(<AccountPage locale={locale} screen={screen} />);
      expect(html).toContain(load(locale).t('loading'));
      expect(html).not.toContain('<input');
    }
});

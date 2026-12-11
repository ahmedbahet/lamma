import { it, expect } from 'vitest';
import { load, messages, normalizeArabic } from './index';
it('loads matching dictionaries with Arabic by default', () => {
  expect(load().dir).toBe('rtl');
  expect(load('en').dir).toBe('ltr');
  expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages['ar-EG']).sort());
});
it('normalizes Arabic for lookup while preserving mixed scripts', () => {
  const s = normalizeArabic('  أَحــمد  عَلَى ١٢ Hi 👋 ');
  expect(s).toBe('احمد علي 12 Hi 👋');
  expect(normalizeArabic(s)).toBe(s);
});

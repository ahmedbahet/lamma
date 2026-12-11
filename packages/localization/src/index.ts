export const messages = {
  'ar-EG': {
    brand: 'لَمّة',
    play: 'يلا نلعب',
    home: 'الرئيسية',
    games: 'الألعاب',
    discover: 'اكتشف',
    dating: 'التعارف',
    chats: 'المحادثات',
    profile: 'الملف الشخصي',
    notifications: 'الإشعارات',
    search: 'البحث',
    wallet: 'المحفظة',
    locale: 'اللغة',
    theme: 'المظهر',
    dark: 'داكن',
    light: 'فاتح',
    system: 'حسب الجهاز',
    offline: 'إنت مش متصل بالإنترنت',
    retry: 'حاول تاني',
    error: 'حصلت مشكلة',
    loading: 'جارٍ التحميل',
    empty: 'لسّه مفيش حاجة هنا',
    soon: 'قريبًا',
    nav: 'التنقل الرئيسي',
    close: 'إغلاق',
    denied: 'مش مسموح لك تدخل هنا',
    tagline: 'مش مجرد لعبة.. دي لمة.',
    switchLanguage: 'English',
  },
  en: {
    brand: 'Lamma',
    play: 'Let’s play',
    home: 'Home',
    games: 'Games',
    discover: 'Discover',
    dating: 'Dating',
    chats: 'Chats',
    profile: 'Profile',
    notifications: 'Notifications',
    search: 'Search',
    wallet: 'Wallet',
    locale: 'Language',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    system: 'System',
    offline: 'You’re offline',
    retry: 'Try again',
    error: 'Something went wrong',
    loading: 'Loading',
    empty: 'Nothing here yet',
    soon: 'Coming soon',
    nav: 'Main navigation',
    close: 'Close',
    denied: 'Access denied',
    tagline: 'More than a game. A gathering.',
    switchLanguage: 'العربية',
  },
} as const;
export type Locale = keyof typeof messages;
export type Key = keyof typeof messages.en;
export function load(locale: Locale = 'ar-EG') {
  return { dir: locale === 'en' ? 'ltr' : 'rtl', t: (key: Key) => messages[locale][key] } as const;
}
export function normalizeArabic(text: string) {
  return text
    .normalize('NFKC')
    .replace(/\u0640|[\u064B-\u065F]|\u0670/gu, '')
    .replace(/[إأآٱ]/gu, 'ا')
    .replace(/ى/gu, 'ي')
    .replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 1632))
    .trim()
    .replace(/\s+/gu, ' ');
}

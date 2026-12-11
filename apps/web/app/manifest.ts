import type { MetadataRoute } from 'next';
import { load } from '@lamma/localization';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: load().t('brand'),
    short_name: load().t('brand'),
    start_url: '/home',
    display: 'standalone',
    lang: 'ar-EG',
    dir: 'rtl',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}

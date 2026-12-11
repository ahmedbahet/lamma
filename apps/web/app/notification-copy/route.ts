import { load } from '@lamma/localization';
import { cookies } from 'next/headers';
export async function GET() {
  const { t } = load((await cookies()).get('locale')?.value === 'en' ? 'en' : 'ar-EG');
  return Response.json(
    { title: t('brand'), body: t('n.update') },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

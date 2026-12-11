import { renderCard } from '../../../features/games/card';
export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['ar-EG.png', 'en.png'].includes(locale)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await renderCard(locale === 'en.png' ? 'en' : 'ar-EG')), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
  });
}

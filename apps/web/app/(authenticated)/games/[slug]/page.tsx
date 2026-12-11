import { Center } from '../../../../features/games/center';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <Center slug={(await params).slug} />;
}

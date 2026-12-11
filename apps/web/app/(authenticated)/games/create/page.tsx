import { Create } from '../../../../features/games/center';
export default async function Page({ searchParams }: { searchParams: Promise<{ game: string }> }) {
  return <Create slug={(await searchParams).game} />;
}

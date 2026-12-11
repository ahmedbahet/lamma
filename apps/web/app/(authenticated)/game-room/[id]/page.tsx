import { Lobby } from '../../../../features/games/center';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Lobby id={(await params).id} />;
}

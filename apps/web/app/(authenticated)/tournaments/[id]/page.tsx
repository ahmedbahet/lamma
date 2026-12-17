import { TournamentScreen } from '../../../../features/competition/tournaments';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TournamentScreen id={(await params).id} />;
}

import { notFound } from 'next/navigation';
import { datingUserId } from '@lamma/validation';
import { DatingPage } from '../../../../features/dating/page';
import { isDatingRoute } from '../../../../features/dating/routes';

export default async function Page({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = await params;
  const [route, id, ...rest] = section;
  if (
    !isDatingRoute(route) ||
    rest.length ||
    (id !== undefined &&
      (!['matches', 'rooms'].includes(route) || !datingUserId.safeParse(id).success))
  )
    notFound();
  return <DatingPage route={route} id={id} />;
}

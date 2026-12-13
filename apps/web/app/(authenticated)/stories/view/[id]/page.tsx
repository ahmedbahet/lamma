import { StoryViewer } from '../../../../../features/stories/viewer';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StoryViewer key={id} id={id} />;
}

import { StoryInsights } from '../../../../../features/stories/archive';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StoryInsights id={id} />;
}

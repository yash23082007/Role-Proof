import ReviewWorkspace from '../../../components/ReviewWorkspace';

export default async function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReviewWorkspace key={id} checkId={id} />;
}

import ArtifactInput from '../../../components/ArtifactInput';
export default async function NewCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const sample = (await searchParams).sample === '1';
  return <ArtifactInput key={sample ? 'sample' : 'empty'} sample={sample} />;
}

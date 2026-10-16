export default function SourceBadge({ status }: { status: string }) {
  const label = status === 'retrieved' ? 'Retrieved' : status === 'supplied' ? 'Supplied by you' : status === 'failed' ? 'Could not retrieve' : status;
  return <span className={`source-badge source-${status}`}>{label}</span>;
}

const stageLabels: Record<string, string> = {
  queued: 'Queued for analysis',
  source_retrieval: 'Preparing supplied sources',
  retrieving_sources: 'Retrieving permitted public sources',
  extracting_claims: 'Extracting claims from supplied material',
  evaluating_rules: 'Comparing claims with deterministic rules',
  persisting_report: 'Saving the evidence report',
};

export default function AnalysisProgress({ active, stage }: { active: boolean; stage?: string }) {
  if (!active) return null;
  return <div className="progress-card" role="status" aria-live="polite"><span className="spinner"/><div><strong>{stageLabels[stage || ''] || 'Analysis in progress'}</strong><p>Current stage is saved by the API and refreshed from the run status endpoint.</p></div></div>;
}

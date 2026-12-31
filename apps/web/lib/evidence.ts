import type { Report, Source, Finding } from './schemas';
export const missing = 'Not found in supplied text';
export const sourceName = (s: Source) => s.filename || s.url || 'Supplied text';
export const sourceCode = (r: Report, id: string) =>
  'SRC-' + String(r.sources.findIndex((s) => s.id === id) + 1).padStart(3, '0');
export function valueOf(r: Report, label: string) {
  const value = r.claims.find((c) => c.label === label)?.value;
  return value === missing ? '' : value || '';
}
export function chain(r: Report, f: Finding) {
  const labels: Record<string, string[]> = {
    'R-PAYMENT-01': ['Payment / fee language'],
    'R-DOMAIN-01': ['Contact email', 'Application URL'],
    'R-EMAIL-01': ['Contact email'],
    'R-PROMISE-01': ['Major promise'],
    'R-SOURCE-01': ['Company'],
    'R-CONFLICT-01': [f.title.split(' differs')[0]],
  };
  const claims = r.claims.filter((c) => labels[f.rule_id]?.includes(c.label));
  const sources = r.sources.filter(
    (s) => s.id === f.source_id || claims.some((c) => c.artifact_id === s.id && c.original_value !== missing),
  );
  return { sources, claims, question: r.questions.find((q) => q.finding_id === f.id) };
}

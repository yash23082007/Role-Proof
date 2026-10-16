export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function stateLabel(state: string) {
  return ({ attention: 'Review carefully', conflict: 'Inconsistency', consistent: 'Consistent statement', open: 'Open question' } as Record<string, string>)[state] || state;
}

export function findingTone(state: string) {
  if (state === 'attention' || state === 'conflict') return 'attention';
  if (state === 'consistent') return 'positive';
  return 'neutral';
}

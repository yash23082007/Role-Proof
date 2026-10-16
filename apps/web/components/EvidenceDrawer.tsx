'use client';

import type { Source } from '../lib/schemas';
import SourceBadge from './SourceBadge';
import { formatDate } from '../lib/formatters';

export default function EvidenceDrawer({ source, onClose }: { source: Source | null; onClose: () => void }) {
  if (!source) return null;
  return <div className="drawer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><aside className="evidence-drawer" role="dialog" aria-modal="true" aria-labelledby="evidence-title"><div className="drawer-heading"><div><span className="eyebrow">SOURCE RECORD</span><h2 id="evidence-title">Evidence details</h2></div><button className="icon-button" aria-label="Close evidence" onClick={onClose}>×</button></div><SourceBadge status={source.status}/><p className="source-url">{source.url || 'Text supplied in this review'}</p><dl className="source-meta"><dt>Type</dt><dd>{source.kind.replaceAll('_', ' ')}</dd><dt>Checked</dt><dd>{formatDate(source.retrieved_at)}</dd></dl><h3>What was observed</h3><p>{source.detail}</p>{source.excerpt && <><h3>Excerpt</h3><blockquote>{source.excerpt}</blockquote></>}</aside></div>;
}

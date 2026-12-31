'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Report } from '../lib/schemas';
import { sourceName, sourceCode, chain, missing } from '../lib/evidence';
import { formatDate } from '../lib/formatters';
import SourceBadge from './SourceBadge';
export default function SourceTrailPanel({
  report,
  full,
  inspect,
}: {
  report: Report;
  full?: boolean;
  inspect: (id: string) => void;
}) {
  const [filter, setFilter] = useState('all');
  const rows = report.sources.filter((s) => filter === 'all' || s.status === filter);
  return (
    <section>
      {full ? (
        <div className="filters">
          {Object.entries({
            all: 'All',
            supplied: 'User-provided',
            retrieved: 'Retrieved',
            failed: 'Unavailable',
          }).map(([value, label]) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label} ({report.sources.filter((s) => value === 'all' || s.status === value).length})
            </button>
          ))}
        </div>
      ) : (
        <div className="section-title between">
          <h2>Source records</h2>
          <a href="#sources">Open library</a>
        </div>
      )}
      {!rows.length && <p>No sources in this category.</p>}
      {rows.map((s) => (
        <article key={s.id} className={full ? 'paper pad record ' + s.status : ''}>
          <div className="between source-row">
            <button onClick={() => inspect(s.id)}>
              <code>{sourceCode(report, s.id)}</code> {sourceName(s)}
            </button>
            <SourceBadge status={s.status} />
            {full && <time>{formatDate(s.retrieved_at)}</time>}
          </div>
          {full && (
            <>
              <p>{s.detail}</p>
              {s.excerpt ? (
                <blockquote>{s.excerpt}</blockquote>
              ) : (
                <Link href="/checks/new">Paste page text in a new review →</Link>
              )}
              <p className="linked">
                Linked claims ·{' '}
                {report.claims
                  .filter((c) => c.artifact_id === s.id && c.value !== missing && c.original_value !== missing)
                  .map((c) => c.label)
                  .join(', ') || 'None'}
              </p>
              <p className="linked">
                Related rules ·{' '}
                {report.findings
                  .filter((f) => chain(report, f).sources.includes(s))
                  .map((f) => f.rule_id)
                  .join(', ') || 'None'}
              </p>
            </>
          )}
        </article>
      ))}
    </section>
  );
}

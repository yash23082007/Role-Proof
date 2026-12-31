'use client';
import { useState } from 'react';
import { chain, sourceCode } from '../lib/evidence';
import { ruleMeta, formatDate } from '../lib/formatters';
import type { Report } from '../lib/schemas';
export default function FindingsExplorer({
  report,
  inspect,
}: {
  report: Report;
  inspect: (id: string, h?: string) => void;
}) {
  const [filter, setFilter] = useState('all');
  const labels: Record<string, string> = {
    all: 'All',
    conflict: 'Inconsistent',
    attention: 'Needs attention',
    open: 'Unverified',
    consistent: 'Consistent',
  };
  const rows = report.findings.filter((f) => filter === 'all' || filter === f.state);
  return (
    <section className="explorer">
      <div className="filters">
        {Object.entries(labels).map(([key, name]) => {
          const count = report.findings.filter((f) => key === 'all' || f.state === key).length;
          return count ? (
            <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {name} ({count})
            </button>
          ) : null;
        })}
      </div>
      {rows.map((f) => {
        const { claims, sources, question } = chain(report, f);
        return (
          <article key={f.id} className={f.state} data-rule-id={f.rule_id}>
            <div className="between">
              <div>
                <code>{f.rule_id}</code>
                <time className="long">　 {formatDate(report.updated_at)}</time>
              </div>
              <span className={'badge ' + f.state}>{labels[f.state]}</span>
            </div>
            <h2>{f.title}</h2>
            <p className="short">{f.explanation}</p>
            <div className="long">
              <p>
                Related claims ·{' '}
                <strong>{claims.map((c) => c.label).join(', ') || 'Review scope'}</strong>
              </p>
              <blockquote>{f.evidence}</blockquote>
              <div className="pair">
                <div>
                  <strong>What this establishes</strong>
                  <p>{f.explanation}</p>
                </div>
                <div>
                  <strong>What this does not establish</strong>
                  <p>{ruleMeta(f.rule_id).doesNotImply}</p>
                </div>
              </div>
            </div>
            <div className="row trail">
              {sources.map((s) => (
                <button className="link" key={s.id} onClick={() => inspect(s.id, f.evidence)}>
                  {sourceCode(report, s.id)} ↗
                </button>
              ))}
              <a href="#map">Evidence map →</a>
              {question && (
                <a href="#questions">
                  Q-{String(report.questions.indexOf(question) + 1).padStart(2, '0')}
                </a>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

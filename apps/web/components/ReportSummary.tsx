'use client';
import { useState, useEffect, useRef } from 'react';
import type { Report } from '../lib/schemas';
import { chain, sourceCode, sourceName, valueOf } from '../lib/evidence';
import { CopyButton } from './ReviewTools';
import { stateLabel } from '../lib/formatters';
export function Questions({
  report,
  full,
  selected,
  setSelected,
}: {
  report: Report;
  full?: boolean;
  selected: string[];
  setSelected: (values: string[]) => void;
}) {
  const items = report.questions;
  const picked = items.filter((q) => selected.includes(q.text));
  const message = [
    'Hello,',
    '',
    'Thank you for sharing the details of the ' +
      (valueOf(report, 'Role title') || 'open') +
      ' position. Could you clarify the following in writing?',
    '',
    ...picked.map((q, i) => i + 1 + '. ' + q.text),
    '',
    'Thank you.',
  ].join('\n');
  const groups: Record<string, typeof items> = {};
  for (const q of full ? items : items.slice(0, 3)) {
    const name = !full
      ? 'Unresolved questions'
      : /Payment|Compensation/.test(q.topic)
        ? 'Compensation & payment terms'
        : /Organization|Contact|Recruiter|Sources/.test(q.topic)
          ? 'Organization & official channels'
          : 'Employment conditions';
    (groups[name] ??= []).push(q);
  }
  return (
    <div className={full ? 'split question-groups' : ''}>
      <div className="stack">
        {Object.entries(groups).map(([topic, group]) => (
          <section key={topic} className={'paper pad ' + (full ? '' : 'tint')}>
            <div className="section-title between">
              <h2>{topic}</h2>
              {full ? (
                <code>
                  {group.length} {group.length === 1 ? 'question' : 'questions'}
                </code>
              ) : (
                <a href="#questions">View all {items.length}</a>
              )}
            </div>
            {group.map((q) => {
              const finding = report.findings.find((f) => f.id === q.finding_id);
              return (
                <label className="question row" key={q.text}>
                  <input
                    type="checkbox"
                    checked={selected.includes(q.text)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? [...selected, q.text] : selected.filter((t) => t !== q.text),
                      )
                    }
                  />
                  <span>
                    <code>
                      Q-{String(items.indexOf(q) + 1).padStart(2, '0')} · {q.topic}{' '}
                      {full && finding && ' · ' + finding.rule_id}
                    </code>
                    {q.text}
                    {full && (
                      <span className="why">
                        <strong>Why this matters. </strong>
                        {finding?.explanation || 'The available documents leave this point unverified.'}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
            {!full && (
              <CopyButton text={(picked.length ? picked : items).map((q) => q.text).join('\n')}>
                {picked.length ? 'Copy selected questions' : 'Copy open questions'}
              </CopyButton>
            )}
          </section>
        ))}
      </div>
      {full && (
        <aside className="paper pad tint">
          <small>Due diligence helper</small>
          <h2>Recruiter inquiry draft</h2>
          <p>Select questions to include in your draft. Nothing is sent automatically.</p>
          <pre>{picked.length ? message : 'Select a question to begin.'}</pre>
          <CopyButton text={picked.length ? message : ''}>Copy inquiry draft</CopyButton>
        </aside>
      )}
    </div>
  );
}
export default function EvidenceMap({
  report,
  inspect,
}: {
  report: Report;
  inspect: (id: string, h?: string) => void;
}) {
  const [list, setList] = useState(false),
    [active, setActive] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<string[]>([]);
  const shown = report.findings.filter((f) => !active || f.id === active);
  const inputs = report.sources.filter((s) => shown.some((f) => chain(report, f).sources.includes(s)));
  useEffect(() => {
    const el = root.current!;
    function connect() {
      const rect = el.getBoundingClientRect();
      const paths: string[] = [];
      el.querySelectorAll<HTMLElement>('[data-input]').forEach((node) => {
        const start = node.getBoundingClientRect();
        el.querySelectorAll<HTMLElement>('[data-refs]').forEach((target) => {
          if (!target.dataset.refs?.split(' ').includes(node.dataset.input!)) return;
          const end = target.getBoundingClientRect();
          const x = start.right - rect.left,
            y = start.top + start.height / 2 - rect.top,
            a = end.left - rect.left,
            b = end.top + end.height / 2 - rect.top,
            m = (x + a) / 2;
          paths.push('M' + x + ' ' + y + ' C' + m + ' ' + y + ' ' + m + ' ' + b + ' ' + a + ' ' + b);
        });
      });
      setLines(paths);
    }
    const observer = new ResizeObserver(connect);
    observer.observe(el);
    connect();
    return () => observer.disconnect();
  }, [report, active, list]);
  const headers = ['Source inputs', 'Claims & excerpts', 'Rule findings', 'Open questions'];
  return (
    <section>
      <div className="between section-title">
        <div>
          <h1>Evidence relationship map</h1>
          <p>Choose a connection to isolate it. Open a source to inspect its excerpt.</p>
        </div>
        <div className="filters">
          <button aria-pressed={!list} onClick={() => setList(false)}>
            Graph view
          </button>
          <button aria-pressed={list} onClick={() => setList(true)}>
            Accessible list
          </button>
        </div>
      </div>
      <div className={'paper pad map ' + (list ? 'linear' : '')}>
        <div className="between">
          <strong>
            {active ? 'Showing one connection' : report.findings.length + ' evidence connections'}
          </strong>
          {active && (
            <button className="link" onClick={() => setActive('')}>
              Show all
            </button>
          )}
        </div>
        <div className="chain headings">
          {headers.map((h, i) => (
            <strong key={h}>
              0{i + 1}. {h}
            </strong>
          ))}
        </div>
        <div className="map-body" ref={root}>
          <div className="graph-inputs">
            {inputs.map((s) => (
              <button key={s.id} data-input={s.id} className="node tint" onClick={() => inspect(s.id)}>
                <code>
                  {sourceCode(report, s.id)} · {s.url ? 'PUBLIC PAGE' : 'SUPPLIED'}
                </code>
                <strong>{sourceName(s)}</strong>
                <span>
                  {s.excerpt.slice(0, 90)}
                  {s.excerpt.length > 90 ? '…' : ''}
                </span>
              </button>
            ))}
            {!inputs.length && <p>No direct source</p>}
          </div>
          <svg className="connections" aria-hidden="true">
            {lines.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
          <div>
            {shown.map((f) => {
              const { claims, sources, question } = chain(report, f);
              return (
                <article key={f.id} className="chain">
                  <div className="node tint source-node">
                    <small>{headers[0]}</small>
                    {sources.length
                      ? sources.map((s) => (
                          <button className="link" key={s.id} onClick={() => inspect(s.id, f.evidence)}>
                            {sourceCode(report, s.id)} · {sourceName(s)}
                          </button>
                        ))
                      : 'No direct source'}
                  </div>
                  <button
                    data-refs={sources.map((s) => s.id).join(' ')}
                    className="node"
                    onClick={() => setActive(f.id)}
                  >
                    <small>{headers[1]}</small>
                    {f.state === 'conflict' ? f.evidence : claims.length
                      ? claims.map((c) => (
                          <span key={c.label}>
                            <strong>{c.label}</strong> · {c.value}
                            {c.edited_at && c.value !== c.original_value && ' (user-edited)'}
                          </span>
                        ))
                      : f.evidence}
                  </button>
                  <button className={'node badge ' + f.state} onClick={() => setActive(f.id)}>
                    <code>
                      {f.rule_id} · {stateLabel(f.state)}
                    </code>
                    {f.title}
                  </button>
                  <button className="node tint" onClick={() => setActive(f.id)}>
                    <small>{headers[3]}</small>
                    {question?.text || 'No linked question'}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

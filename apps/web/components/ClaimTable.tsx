'use client';
import { useState } from 'react';
import type { Claim, Report } from '../lib/schemas';
import { missing, sourceCode } from '../lib/evidence';
type Props = {
  report: Report;
  save?: (label: string, value: string) => Promise<void>;
  inspect: (id: string, highlight?: string) => void;
  full?: boolean;
};
function ClaimRow({ claim, report, save, inspect, full }: { claim: Claim } & Props) {
  const [draft, setDraft] = useState<string>(),
    [status, setStatus] = useState('');
  const edited = !!claim.original_value && claim.original_value !== claim.value;
  const absent = claim.value === missing;
  const conflicting = report.findings.some(
    (f) => f.state === 'conflict' && f.title.startsWith(claim.label + ' differs'),
  );
  const statusText = edited
    ? 'User-edited'
    : absent
      ? 'Missing'
      : conflicting
        ? 'Uncertain extraction'
        : 'Original extracted';
  const offset =
    report.sources
      .find((s) => s.id === claim.artifact_id)
      ?.excerpt.indexOf(claim.original_value || claim.value) ?? -1;
  const [expand, setExpand] = useState(false);

  async function submit(value: string) {
    if (!save) return;
    setDraft(undefined);
    if (value === claim.value) return;
    setDraft(value);
    setStatus('Saving…');
    try {
      await save(claim.label, value);
      setDraft(undefined);
      setStatus('Saved');
    } catch {
      setStatus('Save failed');
    }
  }
  return (
    <div className="claim-row">
      <strong>
        {full ? String(report.claims.indexOf(claim) + 1).padStart(2, '0') + '. ' : ''}
        {claim.label}
      </strong>
      <div>
        {save && !full && (
          <button
            className="mobile-value"
            onClick={(e) => {
              const input = e.currentTarget.nextElementSibling as HTMLInputElement;
              setExpand(true);
              requestAnimationFrame(() => input.focus());
            }}
            hidden={expand}
          >
            {claim.value}
          </button>
        )}
        {save ? (
          <input
            className={expand ? 'expanded' : ''}
            aria-label={'Edit ' + claim.label}
            maxLength={500}
            readOnly={status === 'Saving…'}
            value={draft ?? (absent ? '' : claim.value)}
            placeholder="Not found — add if known"
            onChange={(e) => {
              setDraft(e.target.value);
              setStatus('');
            }}
            onBlur={() => {
              setExpand(false);
              if (draft !== undefined && status !== 'Saving…') void submit(draft.trim() || missing);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setDraft(undefined);
            }}
          />
        ) : (
          claim.value
        )}
        {status === 'Save failed' && (
          <button className="link" onClick={() => submit(draft || missing)}>Retry save</button>
        )}
        {edited && (
          <div className="original">
            Original · {claim.original_value}{' '}
            <button
              className="link"
              disabled={status === 'Saving…'}
              onClick={() => submit(claim.original_value!)}
            >
              Restore original
            </button>
          </div>
        )}
      </div>
      {full && (
        <span
          className={
            'badge ' + (edited ? 'edited' : absent ? 'missing' : conflicting ? 'attention' : '')
          }
        >
          {statusText}
        </span>
      )}
      <div>
        {!full && edited && <small>User-edited</small>}
        {(claim.original_value ?? claim.value) !== missing ? (
          <button
            className="link"
            onClick={() => inspect(claim.artifact_id, claim.original_value || claim.value)}
          >
            {sourceCode(report, claim.artifact_id)}
            {full && offset >= 0 ? ' · Character ' + (offset + 1) : ''}
          </button>
        ) : !edited ? (
          'Missing'
        ) : (
          ''
        )}
        <span role="status">{status}</span>
      </div>
    </div>
  );
}
export default function ClaimTable(props: Props) {
  const { report, full, save } = props;
  const [filter, setFilter] = useState('All');
  const claims = report.claims;
  const groups: Record<string, Claim[]> = {
    All: claims,
    'User-edited': claims.filter((c) => c.original_value && c.value !== c.original_value),
    Missing: claims.filter((c) => c.value === missing),
    Conflicting: claims.filter((c) =>
      report.findings.some((f) => f.state === 'conflict' && f.title.startsWith(c.label)),
    ),
  };
  const rows = full ? groups[filter] : claims.filter((c) => c.value !== missing || (c.original_value && c.original_value !== missing));
  return (
    <section className={full ? 'audit' : 'highlights'}>
      <div className="between section-title">
        <h2>{full ? 'Claim verification' : 'Key extracted claims'}</h2>
        {save && <span>Leave a field to save. Clear it to mark it missing.</span>}
      </div>
      {full && (
        <div className="filters">
          {Object.entries(groups).map(([name, list]) => (
            <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>
              {name} ({list.length})
            </button>
          ))}
        </div>
      )}
      <div className="paper claim-list">
        <div className="claim-row tint">
          <strong>Field</strong>
          <strong>{full ? 'Extracted or corrected value' : 'Value'}</strong>
          {full && <strong>Status</strong>}
          <strong>{full ? 'Provenance & audit' : 'Origin'}</strong>
        </div>
        {rows.map((c) => (
          <ClaimRow {...props} key={c.label} claim={c} />
        ))}
        {!rows.length && (
          <p className="pad">
            {claims.length
              ? 'No matching details.'
              : 'No readable text was available. Try pasting the page text in a new review.'}
          </p>
        )}
      </div>
    </section>
  );
}

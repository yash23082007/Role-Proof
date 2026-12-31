'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import PublicDemo from './PublicDemo';
import ReportHeader from './ReportHeader';
import FindingsExplorer from './FindingsExplorer';
import { getCheck, getRunEvents, updateClaim } from '../lib/api';
import { demoSampleReport } from '../lib/demo-data';
import { diffFindings, formatDate, reportToMarkdown } from '../lib/formatters';
import { sourceName, valueOf } from '../lib/evidence';
import type { Report, Source } from '../lib/schemas';

import AnalysisProgress from './AnalysisProgress';
import ClaimTable from './ClaimTable';
import EvidenceDrawer from './EvidenceDrawer';
import FindingsPanel from './FindingsPanel';
import EvidenceMap, { Questions } from './ReportSummary';
import SourceTrailPanel from './SourceTrailPanel';
import ReviewReceipt from './ReviewReceipt';
import { CopyButton, DeleteDialog, ExportPanel, Feedback } from './ReviewTools';

const titles: Record<string, [string, string]> = {
  claims: [
    'Inspect and correct extracted claims',
    'Your changes automatically update the findings. Original document comparisons stay available.',
  ],
  findings: [
    'Findings Explorer',
    'Inspect what triggered each rule, the supporting evidence and the limits of the observation.',
  ],
  sources: [
    'Source Records',
    'Compare supplied documents with public pages. A retrieved page does not establish who owns the site.',
  ],
  questions: [
    'Unresolved Questions',
    'Prepare questions to ask the recruiter and verify key details through an independent contact.',
  ],
  export: [
    'Export Report',
    'Download the saved review as JSON or CSV, or print a receipt with contact details masked.',
  ],
};
export default function ReviewWorkspace({ checkId, mode }: { checkId?: string; mode?: 'demo' }) {
  const demo = mode === 'demo';
  const [report, setReport] = useState<Report | null>(demo ? demoSampleReport : null),
    [view, setView] = useState(demo ? 'guided' : 'overview');
  const [error, setError] = useState(''),
    [deleted, setDeleted] = useState(false);
  const [events, setEvents] = useState<Awaited<ReturnType<typeof getRunEvents>>['items']>([]);
  const [filter, setFilter] = useState('all'),
    [selected, setSelected] = useState<string[]>([]);
  const [source, setSource] = useState<Source | null>(null),
    [highlight, setHighlight] = useState<string>();
  const [receipt, setReceipt] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [changes, setChanges] = useState(''),
    [pending, setPending] = useState(0);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    function sync() {
      const key = window.location.hash.slice(1);
      setView(
        ['map', 'findings', 'sources', 'questions', ...(demo ? [] : ['claims', 'export'])].includes(key)
          ? key
          : demo && key !== 'overview'
            ? 'guided'
            : 'overview',
      );
      setFilter('all');
      setSource(null);
      setReceipt(false);
      setConfirm(false);
      window.scrollTo(0, 0);
    }
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [demo]);
  useEffect(() => {
    if (!checkId) return;
    let active = true,
      timer: number;
    const started = Date.now();
    async function refresh(id: string) {
      try {
        const current = await getCheck(id);
        if (!active) return;
        setReport(current);
        if (current.status === 'running') {
          getRunEvents(id)
            .then((data) => {
              if (active) setEvents(data.items);
            })
            .catch(() => {});
          if (Date.now() - started > 90000)
            throw new Error('Analysis is still running. Reload to check its progress.');
          timer = window.setTimeout(() => refresh(id), 500);
        } else {
          getRunEvents(id)
            .then((r) => {
              if (active) setEvents(r.items);
            })
            .catch(() => {});
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load this review.');
      }
    }
    refresh(checkId);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [checkId]);
  if (demo && view === 'guided') return <PublicDemo />;
  if (deleted)
    return (
      <main className="wrap content">
        <h1>Review deleted from history.</h1>
        <Link className="btn" href="/checks">
          Review history
        </Link>{' '}
        <Link href="/checks/new">Start another review</Link>
      </main>
    );
  if (!report || report.status !== 'completed') {
    if (error || report?.status === 'failed')
      return (
        <main className="wrap content">
          <h1>Review unavailable</h1>
          <p role="alert">{error || report?.error}</p>
          {process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true' && (
            <p>Open this review in the browser that created it. If its cookie expired or was cleared, the report can no longer be opened.</p>
          )}
          <div className="row">
            <Link href="/checks">Review history</Link>
            <Link href="/checks/new">Start a new review</Link>
            <button className="btn" onClick={() => window.location.reload()}>
              Retry
            </button>
          </div>
        </main>
      );
    return <AnalysisProgress stage={report?.stage} events={events} id={checkId || ''} />;
  }
  const r = report;
  const title = valueOf(r, 'Role title') || 'Opportunity review';
  const company = [
    valueOf(r, 'Company'),
    valueOf(r, 'Work mode'),
    valueOf(r, 'Location'),
    valueOf(r, 'Location / work mode'),
  ]
    .filter(Boolean)
    .join(' · ');
  const overview = view === 'overview';
  function inspect(id: string, text?: string) {
    setSource(r.sources.find((s) => s.id === id) || null);
    setHighlight(text);
  }
  function save(label: string, value: string) {
    setPending((n) => n + 1);
    const task = queue.current
      .then(async () => {
        setError('');
        const updated = await updateClaim(r.id, label, value);
        const changes = diffFindings(r.findings, updated.findings);
        setChanges(changes.join(' · ') || label + ' updated. Findings recalculated.');
        setFilter((current) => updated.findings.some((f) => f.state === current) ? current : 'all');
        setSelected((current) => current.filter((text) => updated.questions.some((q) => q.text === text)));
        setReport(updated);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not save the change.');
        throw e;
      })
      .finally(() => setPending((n) => n - 1));
    queue.current = task.catch(() => {});
    return task;
  }
  const questions = (
    <Questions report={r} full={view === 'questions'} selected={selected} setSelected={setSelected} />
  );
  const findings = (
    <FindingsPanel
      findings={r.findings}
      findingFilter={filter}
      onFilterChange={setFilter}
      sourceLabelsById={Object.fromEntries(r.sources.map((s) => [s.id, sourceName(s)]))}
      onEvidence={inspect}
    />
  );
  const sources = <SourceTrailPanel report={r} inspect={inspect} full={view === 'sources'} />;
  const claims = (
    <ClaimTable report={r} save={demo ? undefined : save} inspect={inspect} full={view === 'claims'} />
  );
  return (
    <main className={'report view-' + view}>
      <ReportHeader r={r} demo={demo} view={view} inspect={inspect} />
      {view !== 'map' && (
        <section className="mast dark">
          <div className="wrap">
            <div className="between">
              <div>
                <small>
                  {overview
                    ? r.id +
                      '　·　' +
                      (demo ? '26 Dec 2026' : formatDate(r.created_at))
                    : (
                        {
                          claims: 'Stage 2 · Claim audit & correction',
                          sources: 'Source library',
                          questions: 'Open inquiry',
                          findings: 'Deterministic rule audit',
                          export: 'Portable evidence record',
                        } as Record<string, string>
                      )[view]}
                </small>
                <h1>{overview ? title : titles[view][0]}</h1>
                <p>
                  {overview
                    ? company
                    : view === 'export'
                      ? 'Download the report for ' + [title, company].filter(Boolean).join(' · ') + '.'
                      : titles[view][1]}
                </p>
              </div>
              {overview && !demo && (
                <div className="row report-actions">
                  {r.claims.length > 0 && (
                    <a href="#claims" className="btn small secondary">
                      <Pencil />
                      Edit all {r.claims.length} claims
                    </a>
                  )}
                  <button className="btn small delete" onClick={() => setConfirm(true)}>
                    Delete review
                  </button>
                </div>
              )}
              {view === 'questions' && (
                <code>
                  {r.questions.filter((q) => selected.includes(q.text)).length} selected for inquiry
                </code>
              )}
            </div>
            {overview && (
              <div className="summary">
                <p className="long">
                  This dossier organizes {r.claims.length} claim fields from {r.sources.length} source{' '}
                  {r.sources.length === 1 ? 'record' : 'records'}. {r.findings.length} rule observations
                  surfaced{r.findings.length ? ' including “' + r.findings[0].title + '”' : ''}.{' '}
                  {r.questions.length} questions remain for independent verification.
                </p>
                <div className="note">
                  <strong className="long">No verdict issued</strong>
                  <p className="long">
                    This is a structured review, not a fraud verdict. Confirm important details
                    independently.
                  </p>
                  <span className="short">
                    No safety verdict issued. {r.findings.length} rule findings and {r.questions.length}{' '}
                    open questions recorded.
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
      <div className="wrap content">
        {error && <p role="alert">{error}</p>}
        {pending > 0 ? (
          <p role="status">Saving changes…</p>
        ) : (
          changes && (overview || view === 'claims') && (
            <p role="status" className="notice">
              <strong>What changed:</strong> {changes}
            </p>
          )
        )}
        {!demo && (overview || view === 'claims') && r.sources.some((s) => s.status === 'failed') && (
          <p className="notice">
            Some public pages were unavailable or retrieval was disabled.{' '}
            <a href="#sources">Inspect source records</a>
          </p>
        )}
        {overview && (
          <div className="split">
            <div className="stack">
              {claims}
              <section>
                <div className="between section-title">
                  <h2>Findings summary</h2>
                  <a href="#findings">Open explorer</a>
                </div>
                {findings}
              </section>
            </div>
            <aside className="stack">
              {questions}
              {sources}
              <div className="note">
                <h3>Scope limits</h3>
                {r.limitations.map((l) => (
                  <p key={l}>{l}</p>
                ))}
                <Link href="/methodology">View rules →</Link>
              </div>
              <div className="row">
                <button className="btn small secondary" onClick={() => setReceipt(true)}>
                  Review receipt
                </button>
                <CopyButton text={reportToMarkdown(r, { redact: true })}>
                  Copy masked Markdown
                </CopyButton>
              </div>
              {events.length > 0 && (
                <section>
                  <h2>Run timeline</h2>
                  {events.map((e) => (
                    <div key={e.id} className="between source-row">
                      <strong>{e.stage.replaceAll('_', ' ')}</strong>
                      <code>{formatDate(e.created_at)}</code>
                    </div>
                  ))}
                </section>
              )}
              {!demo && <Feedback id={r.id} />}
              <Link href="/checks/new" className="btn">
                Review another opportunity
              </Link>
            </aside>
          </div>
        )}
        {view === 'map' && <EvidenceMap report={r} inspect={inspect} />}
        {view === 'findings' && <FindingsExplorer report={r} inspect={inspect} />}
        {view === 'questions' && questions}
        {view === 'sources' && sources}
        {view === 'claims' && (
          <>
            {claims}
            <div className="between ruled">
              <p>Edits save automatically. You can return to these fields at any time.</p>
              <a className="btn" href="#overview">
                Open evidence report
              </a>
            </div>
          </>
        )}
        {view === 'export' && !pending && <ExportPanel report={r} receipt={() => setReceipt(true)} />}
      </div>
      {confirm && (
        <DeleteDialog
          id={r.id}
          title={[title, company].filter(Boolean).join(' — ')}
          counts={[r.claims.length, r.sources.length, r.findings.length, r.questions.length]}
          onClose={() => setConfirm(false)}
          onDeleted={() => setDeleted(true)}
        />
      )}
      <EvidenceDrawer
        source={source}
        sourceNumber={r.sources.findIndex((s) => s.id === source?.id) + 1}
        highlightText={highlight}
        onClose={() => setSource(null)}
      />
      <ReviewReceipt report={r} open={receipt} onClose={() => setReceipt(false)} />
    </main>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ArtifactInput, { type ArtifactForm } from './ArtifactInput';
import ClaimTable from './ClaimTable';
import EmptyState from './EmptyState';
import EvidenceDrawer from './EvidenceDrawer';
import FindingCard from './FindingCard';
import ReviewReceipt from './ReviewReceipt';
import SourceBadge from './SourceBadge';
import { createCheck, deleteCheck, exportUrl, getCheck, getRunEvents, submitFeedback, updateClaim } from '../lib/api';
import { demoSampleReport } from '../lib/demo-data';
import { diffFindings, formatDate, reportToMarkdown, stateLabel } from '../lib/formatters';
import type { Report, Source } from '../lib/schemas';

export default function ReviewWorkspace({ mode = 'create', initialText = '', checkId }: { mode?: 'create' | 'demo'; initialText?: string; checkId?: string }) {
  const router = useRouter();
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [error, setError] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [highlightText, setHighlightText] = useState<string | undefined>(undefined);
  const [deleted, setDeleted] = useState(false);
  const [lastForm, setLastForm] = useState<ArtifactForm | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<'useful' | 'incorrect_match' | 'could_not_verify' | null>(null);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [findingFilter, setFindingFilter] = useState<string>('all');
  const [runEvents, setRunEvents] = useState<Array<{ id: number; status: string; stage: string; created_at: string }>>([]);
  const [whatChanged, setWhatChanged] = useState<string[]>([]);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const resetReportUiState = () => {
    setSource(null);
    setHighlightText(undefined);
    setFeedbackKind(null);
    setFeedbackNote('');
    setFeedbackSent(false);
    setFindingFilter('all');
    setWhatChanged([]);
    setReceiptOpen(false);
    setCopiedMd(false);
  };

  const inspectSource = useCallback((sourceId: string, highlight?: string) => {
    if (!report) return;
    const found = report.sources.find(item => item.id === sourceId) || null;
    setSource(found);
    setHighlightText(highlight);
  }, [report]);

  const waitForRun = async (id: string, onUpdate: (value: Report) => void) => {
    let current = await getCheck(id);
    onUpdate(current);
    const deadline = Date.now() + 90_000;
    while (current.status === 'running' && Date.now() < deadline) {
      setProgressStage(current.stage);
      await new Promise(resolve => window.setTimeout(resolve, 500));
      current = await getCheck(id);
      onUpdate(current);
    }
    if (current.status === 'running') throw new Error('This analysis is still running. Reload this page to continue tracking it.');
    return current;
  };

  useEffect(() => {
    if (!checkId) return;
    let active = true;
    resetReportUiState();
    setBusy(true);
    waitForRun(checkId, value => { if (active) { setReport(value); setProgressStage(value.stage); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Review could not be loaded.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [checkId]);

  useEffect(() => {
    if (!report?.id || report.id === demoSampleReport.id) { setRunEvents([]); return; }
    let active = true;
    getRunEvents(report.id)
      .then(data => { if (active) setRunEvents(data.items); })
      .catch(() => { /* optional timeline */ });
    return () => { active = false; };
  }, [report?.id, report?.status]);

  const submit = async (form: ArtifactForm) => {
    resetReportUiState();
    setBusy(true); setProgressStage('queued'); setError(''); setDeleted(false); setLastForm(form);
    try {
      const result = await createCheck({ text: form.text, listing_url: form.listingUrl, source_urls: form.sourceUrls.split(/[\n,]+/).map(x => x.trim()).filter(Boolean).slice(0, 3), files: form.files });
      setReport(result);
      router.replace(`/checks/${encodeURIComponent(result.id)}`);
      if (result.status === 'running') await waitForRun(result.id, value => { setReport(value); setProgressStage(value.stage); });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The review could not be created. Please try again.'); }
    finally { setBusy(false); setProgressStage(''); }
  };

  const saveClaim = useCallback(async (label: string, value: string) => {
    if (!report || report.id === demoSampleReport.id) return;
    setError('');
    try {
      const updated = await updateClaim(report.id, label, value);
      const changes = diffFindings(report.findings, updated.findings);
      setWhatChanged(changes.length > 0 ? changes : [`${label} updated · findings recalculated with no state changes`]);
      setReport(updated);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save this change.';
      setError(message);
      throw reason;
    }
  }, [report]);

  const remove = async () => {
    if (!report) return;
    if (report.id === demoSampleReport.id) {
      setReport(null);
      resetReportUiState();
      return;
    }
    try { await deleteCheck(report.id); setReport(null); setDeleted(true); resetReportUiState(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not delete this review.'); }
  };

  const download = async (format: 'json' | 'csv') => {
    if (!report || report.id === demoSampleReport.id) return;
    const response = await fetch(exportUrl(report.id, format));
    if (!response.ok) { setError('The report export could not be downloaded.'); return; }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `roleproof-${report.id}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      anchor.remove();
    }, 1000);
  };

  const copyMarkdownSummary = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportToMarkdown(report));
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      setError('Could not copy Markdown summary to clipboard.');
    }
  };

  const submitReviewFeedback = async () => {
    if (!report || !feedbackKind || report.id === demoSampleReport.id) return;
    setFeedbackBusy(true);
    setError('');
    try {
      await submitFeedback(report.id, feedbackKind, feedbackNote);
      setFeedbackSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save feedback.');
    } finally {
      setFeedbackBusy(false);
    }
  };

  if (report) {
    const isPreview = report.id === demoSampleReport.id;
    const retrievalDisabled = report.sources.some(item => item.detail.includes('URL_FETCH_ENABLED=false'));
    const filteredFindings = findingFilter === 'all' ? report.findings : report.findings.filter(item => item.state === findingFilter);
    const availableStates = ['attention', 'conflict', 'open', 'consistent'].filter(state => report.findings.some(item => item.state === state));
    const sourceLabelsById = Object.fromEntries(report.sources.map(item => [item.id, item.filename || item.url || 'Supplied text']));
    return <main className="page-shell review-shell">
      <div className="review-titlebar">
        <div>
          <Link href="/checks/new" className="back-link">← New review</Link>
          <span className="eyebrow">EVIDENCE REVIEW · <code className="mono-id">{report.id}</code></span>
          <h1>Here’s what the material says.</h1>
          <p>Created {formatDate(report.created_at)} · This is a structured review, not a fraud verdict.</p>
        </div>
        <div className="export-menu">
          <button type="button" className="button button-secondary" onClick={() => setReceiptOpen(true)}>Review receipt</button>
          <button type="button" className="button button-secondary" onClick={() => void copyMarkdownSummary()}>{copiedMd ? 'Copied MD ✓' : 'Copy Markdown'}</button>
          {!isPreview && (
            <>
              <button type="button" className="button button-secondary" onClick={() => void download('json')}>Export JSON ↓</button>
              <button type="button" className="button button-secondary" onClick={() => void download('csv')}>Export CSV ↓</button>
            </>
          )}
          <button type="button" className="icon-button danger" aria-label="Delete review" onClick={() => void remove()}>⌫</button>
        </div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {retrievalDisabled && (
        <div className="retrieval-notice" role="status">
          <strong>Public page retrieval is disabled in this environment.</strong> Findings reflect only the supplied text and uploaded files.
        </div>
      )}
      {whatChanged.length > 0 && (
        <div className="what-changed-banner" role="status">
          <strong>What changed:</strong> {whatChanged.join(' · ')}
        </div>
      )}
      {busy && <div className="progress-card" role="status"><span className="spinner"/><div><strong>{progressStage.replaceAll('_', ' ') || 'Analysis in progress'}</strong><p>Refreshed from the persisted run status.</p></div></div>}
      {(report.error || report.status === 'failed') && <p className="form-error" role="alert">{report.error || 'Analysis failed. You can retry with the supplied materials.'}</p>}
      {report.status === 'failed' && lastForm && <button className="button button-secondary" onClick={() => void submit(lastForm)}>Retry with the supplied materials</button>}
      {report.status === 'failed' && !lastForm && <Link className="button button-secondary" href="/checks/new">Start a new review to resubmit materials</Link>}
      <div className="report-summary"><div><span className="eyebrow">REVIEW SCOPE</span><p>{report.scope}</p></div><div><span className="eyebrow">SOURCES</span><strong>{report.sources.length}</strong><small>supplied or checked</small></div><div><span className="eyebrow">STATUS</span><strong className={`status-${report.status}`}>{report.status}</strong><small>{report.methodology_version} method</small></div></div>
      <div className="review-columns"><div className="review-primary"><section className="panel findings-panel"><div className="panel-heading"><div><span className="eyebrow">WHAT TO REVIEW</span><h2>Findings &amp; open questions</h2></div><span className="tiny-note">{filteredFindings.length} of {report.findings.length} items</span></div>{availableStates.length > 1 && <div className="filter-bar" role="group" aria-label="Filter findings"><button type="button" className={`feedback-chip${findingFilter === 'all' ? ' active' : ''}`} onClick={() => setFindingFilter('all')}>All ({report.findings.length})</button>{availableStates.map(state => { const count = report.findings.filter(item => item.state === state).length; return <button key={state} type="button" className={`feedback-chip${findingFilter === state ? ' active' : ''}`} onClick={() => setFindingFilter(state)}>{stateLabel(state)} ({count})</button>; })}</div>}<div className="finding-list">{filteredFindings.map(item => <FindingCard key={item.id} finding={item} sourceLabel={item.source_id ? sourceLabelsById[item.source_id] : undefined} onEvidence={inspectSource}/>)}</div></section><ClaimTable claims={report.claims} sources={report.sources} onSave={saveClaim} onInspectSource={inspectSource}/></div><aside className="review-aside"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">SOURCE TRAIL</span><h2>What we looked at</h2></div></div><div className="source-list">{report.sources.map(item => <button type="button" className="source-item" key={item.id} onClick={() => inspectSource(item.id)}><span className="source-title">{item.filename || item.url || 'Supplied text'}</span><SourceBadge status={item.status}/><span className="source-detail">{item.detail}</span></button>)}</div></section>{runEvents.length > 0 && <section className="panel"><div className="panel-heading"><div><span className="eyebrow">STAGE LOG</span><h2>Run timeline</h2></div></div><ul className="timeline-list">{runEvents.map(event => <li className="timeline-item" key={event.id}><strong>{event.stage.replaceAll('_', ' ')}</strong><span>{formatDate(event.created_at)}</span></li>)}</ul></section>}<section className="caution-card"><span className="caution-mark">i</span><div><strong>Unknown is not unsafe.</strong><p>A missing match, inaccessible page, or unusual detail does not establish wrongdoing. Verify important facts through a contact you find independently.</p></div></section><section className="panel limitation-panel"><h2>Scope limits</h2><ul>{report.limitations.map(item => <li key={item}>{item}</li>)}</ul></section>{report.status === 'completed' && !isPreview && <section className="panel feedback-panel"><div className="panel-heading"><div><span className="eyebrow">LOCAL FEEDBACK</span><h2>Was this review helpful?</h2></div></div>{feedbackSent ? <p className="success-notice notice">Feedback saved locally for this review.</p> : <><div className="feedback-options">{([['useful', 'Useful'], ['incorrect_match', 'Incorrect match'], ['could_not_verify', 'Could not verify']] as const).map(([kind, label]) => <button key={kind} type="button" className={`feedback-chip${feedbackKind === kind ? ' active' : ''}`} onClick={() => setFeedbackKind(kind)}>{label}</button>)}</div><textarea className="compact-textarea" rows={2} maxLength={300} placeholder="Optional note about this review…" value={feedbackNote} onChange={e => setFeedbackNote(e.target.value)} /><button type="button" className="button button-secondary" disabled={!feedbackKind || feedbackBusy} onClick={() => void submitReviewFeedback()}>{feedbackBusy ? 'Saving…' : 'Save feedback'}</button></>}</section>}</aside></div>
      <EvidenceDrawer source={source} highlightText={highlightText} onClose={() => { setSource(null); setHighlightText(undefined); }}/>
      <ReviewReceipt report={report} open={receiptOpen} onClose={() => setReceiptOpen(false)}/>
    </main>;
  }

  if (checkId && !report && !error) return <main className="page-shell"><div className="progress-card" role="status"><span className="spinner"/><div><strong>{progressStage ? `Analysis: ${progressStage.replaceAll('_', ' ')}` : 'Loading saved review'}</strong><p>Checking the persisted run status and stage.</p></div></div></main>;
  if (checkId && !report && error) return <main className="page-shell"><p className="form-error" role="alert">{error}</p><EmptyState title="Review unavailable" message="This review may have been deleted or the local API may be offline."/></main>;
  if (deleted) return <main className="page-shell"><div className="notice success-notice">Review deleted from local history.</div><EmptyState title="Ready when you are"/></main>;
  return <main className="page-shell create-shell"><div className="create-grid"><ArtifactInput busy={busy} error={error} onSubmit={submit} initialText={initialText} progressStage={progressStage}/><aside className="side-note"><div className="side-note-icon">✳</div><span className="eyebrow">A BETTER WAY TO CHECK</span><h2>Evidence first.<br/>Certainty only when earned.</h2><p>RoleProof organizes what you received, compares a bounded set of public sources, and makes unanswered questions visible.</p><ul><li>Transparent checks, with source links</li><li>Editable extracted details</li><li>No black-box fraud score</li></ul>{mode === 'demo' && <button type="button" className="button button-secondary" onClick={() => { resetReportUiState(); setReport(demoSampleReport); }}>View completed sample →</button>}<div className="privacy-note"><span aria-hidden="true">⌑</span><p>Files are processed for text extraction. The original file bytes are discarded after processing.</p></div>{mode === 'demo' && <p className="demo-caption">The sample uses fictional company and contact details.</p>}</aside></div><EvidenceDrawer source={source} highlightText={highlightText} onClose={() => { setSource(null); setHighlightText(undefined); }}/></main>;
}

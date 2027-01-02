'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDate, redactSensitiveText, reportToMarkdown, stateLabel } from '../lib/formatters';
import type { Report } from '../lib/schemas';

export default function ReviewReceipt({
  report,
  open,
  onClose,
}: {
  report: Report;
  open: boolean;
  onClose: () => void;
}) {
  const [redact, setRedact] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedAlert, setCopiedAlert] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setRedact(true);
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        const first = dialogRef.current?.querySelector('input');
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          closeRef.current?.focus();
        } else if (!event.shiftKey && document.activeElement === closeRef.current) {
          event.preventDefault();
          first?.focus();
        }
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const clean = (value: string) => (redact ? redactSensitiveText(value) : value);

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(reportToMarkdown(report, { redact }));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert('Clipboard unavailable. Select the receipt text to copy it.');
      setCopied(false);
    }
  };

  const buildAskHrEmail = () => {
    const company = report.claims.find((c) => c.label === 'Company')?.value;
    const role = report.claims.find((c) => c.label === 'Role title')?.value;
    const subject = `Verification request: ${role && role !== 'Not found in supplied text' ? role : 'Open role'}${company && company !== 'Not found in supplied text' ? ` at ${company}` : ''}`;
    const lines = report.questions.map((q, i) => `${i + 1}. [${q.topic}] ${clean(q.text)}`);
    return [
      `Subject: ${subject}`,
      '',
      'Hello Recruiting Team,',
      '',
      `I received details about ${role && role !== 'Not found in supplied text' ? role : 'an opportunity'}${company && company !== 'Not found in supplied text' ? ` at ${company}` : ''} and would like to confirm a few points through your official careers channel before proceeding:`,
      '',
      ...(lines.length ? lines : ['1. Can you confirm this role and recruiter authorization?']),
      '',
      'Thank you for confirming.',
      '',
      `(Prepared from Offerstet review ${report.id}; not a fraud verdict.)`,
    ].join('\n');
  };

  const copyAskHrEmail = async () => {
    try {
      await navigator.clipboard.writeText(buildAskHrEmail());
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      window.alert('Clipboard unavailable. Copy the open questions from the receipt instead.');
      setCopiedEmail(false);
    }
  };

  const buildPlacementAlert = () => {
    const company = report.claims.find((c) => c.label === 'Company')?.value || 'an unverified recruiter';
    const flagged = report.findings
      .filter((f) => f.state === 'conflict' || f.state === 'attention')
      .map((f) => `${f.rule_id}: ${f.title}`)
      .slice(0, 3);
    const summary = flagged.length ? flagged.join('; ') : 'open verification questions remain';
    return [
      `Placement alert (Offerstet review ${report.id}): Before replying or paying anything for ${clean(company)}, verify via the official company careers site.`,
      `Signals flagged: ${clean(summary)}.`,
      'If money or OTP/ID was already sent in India, call 1930 or report at cybercrime.gov.in (not a legal/fraud verdict).',
    ].join('\n');
  };

  const copyPlacementAlert = async () => {
    try {
      await navigator.clipboard.writeText(buildPlacementAlert());
      setCopiedAlert(true);
      window.setTimeout(() => setCopiedAlert(false), 2000);
    } catch {
      window.alert('Clipboard unavailable. Copy the findings from the receipt instead.');
      setCopiedAlert(false);
    }
  };

  return (
    <div
      className="receipt-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="receipt-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
      >
        <div className="receipt-toolbar no-print">
          <label className="redact-toggle">
            <input type="checkbox" checked={redact} onChange={(e) => setRedact(e.target.checked)} />
            <span>Mask emails and phone numbers</span>
          </label>
          <div className="saved-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void copyPlacementAlert()}
            >
              {copiedAlert ? 'Copied Alert ✓' : 'Copy Placement Alert'}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void copyAskHrEmail()}
            >
              {copiedEmail ? 'Copied Email ✓' : 'Copy Ask HR Email'}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void copyMarkdown()}
            >
              {copied ? 'Copied Markdown ✓' : 'Copy Markdown'}
            </button>
            <button type="button" className="button button-primary" onClick={() => window.print()}>
              Print / Save PDF
            </button>
            <button
              ref={closeRef}
              type="button"
              className="icon-button"
              aria-label="Close receipt"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        <header className="receipt-header">
          <div>
            <span className="eyebrow">OFFERSTET EVIDENCE RECEIPT</span>
            <h2 id="receipt-title">Opportunity Review File</h2>
            <p className="receipt-meta">
              <code>{report.id}</code> · Created {formatDate(report.created_at)} ·{' '}
              {report.methodology_version} method
            </p>
          </div>
          <span className="receipt-stamp">NOT A FRAUD VERDICT</span>
        </header>

        <p className="receipt-scope">
          <strong>Scope:</strong> {report.scope}
        </p>

        <div className="receipt-section">
          <h3>Findings</h3>
          <ul className="receipt-list">
            {report.findings.map((item) => (
              <li key={item.id}>
                <span className="state-pill">{stateLabel(item.state)}</span>{' '}
                <strong>{item.title}</strong> (<code>{item.rule_id}</code>) — {clean(item.evidence)}
              </li>
            ))}
          </ul>
        </div>

        <div className="receipt-section">
          <h3>Open questions</h3>
          <ul className="receipt-list">
            {report.questions.map((q) => <li key={q.text}>{clean(q.text)}</li>)}
          </ul>
        </div>

        <div className="receipt-section">
          <h3>Extracted claims</h3>
          <dl className="receipt-claims">
            {report.claims.map((claim) => (
              <div key={claim.label} className="receipt-claim-row">
                <dt>{claim.label}</dt>
                <dd>{clean(claim.value)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="receipt-section">
          <h3>Source trail ({report.sources.length})</h3>
          <ul className="receipt-list">
            {report.sources.map((src) => (
              <li key={src.id}>
                <strong>{clean(src.filename || src.url || 'Supplied text')}</strong> ({src.status}) —{' '}
                {clean(src.detail)}
              </li>
            ))}
          </ul>
        </div>

        <footer className="receipt-footer">
          <strong>Scope limits:</strong> {report.limitations.join(' ')}
        </footer>
      </section>
    </div>
  );
}

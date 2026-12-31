'use client';
import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Trash2 } from 'lucide-react';
import { deleteCheck, exportUrl, submitFeedback } from '../lib/api';
import type { Report } from '../lib/schemas';
export function CopyButton({ text, children }: { text: string; children: React.ReactNode }) {
  const [status, setStatus] = useState('');
  return (
    <>
      <button
        className="btn secondary small"
        disabled={!text}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setStatus('Copied');
            setTimeout(() => setStatus(''), 2200);
          } catch {
            setStatus('Copy manually');
          }
        }}
      >
        <Copy />
        {status || children}
      </button>
      {status === 'Copy manually' && (
        <textarea
          readOnly
          onFocus={(e) => e.target.select()}
          aria-label="Copy text manually"
          value={text}
        />
      )}
    </>
  );
}
export function DeleteDialog({
  id,
  title,
  counts,
  onClose,
  onDeleted,
}: {
  id: string;
  title: string;
  counts: number[];
  onClose: () => void;
  onDeleted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className="paper pad"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="delete-title"
    >
      <small>
        <Trash2 /> Permanent deletion
      </small>
      <h2 id="delete-title">Delete saved evidence report?</h2>
      <p>
        <strong>{title}</strong>
      </p>
      <div className="pad tint">
        <strong>What will be permanently removed?</strong>
        <ul>
          {[
            'claims and their corrections',
            'source records and excerpts',
            'rule findings',
            'unresolved questions',
          ].map((label, i) => (
            <li key={label}>
              {counts[i]} {label}
            </li>
          ))}
        </ul>
        <p>Feedback is also removed. Downloaded files remain on your device.</p>
      </div>
      <label>
        Type <code>{id}</code> to confirm permanent removal
        <input autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <p>
        This cannot be undone.{' '}
        <a href={'/checks/' + id + '#export'} onClick={onClose}>
          Export JSON or CSV first
        </a>{' '}
        to keep a copy.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="btn secondary" disabled={busy} onClick={onClose}>
          Keep report
        </button>
        <button
          className="btn danger"
          disabled={busy || value.trim() !== id}
          onClick={async () => {
            setBusy(true);
            try {
              await deleteCheck(id);
              onDeleted();
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Deletion failed');
              setBusy(false);
            }
          }}
        >
          {busy ? 'Deleting…' : 'Delete saved report'}
        </button>
      </div>
    </dialog>
  );
}
export function ExportPanel({ report, receipt }: { report: Report; receipt: () => void }) {
  const [format, setFormat] = useState<'json' | 'csv'>('json'),
    [data, setData] = useState({ json: '', csv: '' }),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function read(format: 'json' | 'csv') {
      const r = await fetch(exportUrl(report.id, format), { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const raw = await r.text();
      if (active) setData((d) => ({ ...d, [format]: raw }));
    }
    Promise.all([read('json'), read('csv')]).catch(() => {
      if (active) setError('Could not prepare both exports. Reopen the report and try again.');
    });
    return () => {
      active = false;
    };
  }, [report]);
  function download(f: 'json' | 'csv') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([data[f]], { type: f === 'json' ? 'application/json' : 'text/csv' }),
    );
    a.download = 'roleproof-' + report.id + '.' + f;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <div className="stack">
      {error && <p role="alert">{error}</p>}
      <div className="pair">
        {(['json', 'csv'] as const).map((f) => (
          <div className="paper pad export-card" key={f}>
            <small>
              {f} (.{f}) · {data[f] ? new Blob([data[f]]).size + ' bytes' : 'Preparing…'}
            </small>
            <h2>{f === 'json' ? 'Complete structured report' : 'Tabular findings & claims'}</h2>
            <p>
              {f === 'json'
                ? 'Includes claims, original values, excerpts, findings, and questions.'
                : 'Includes claims, findings, source details, and questions for a spreadsheet.'}
            </p>
            <button
              className={'btn wide ' + (f === 'csv' ? 'secondary' : '')}
              disabled={!data[f]}
              onClick={() => download(f)}
            >
              <Download />
              Download {f.toUpperCase()}
            </button>
          </div>
        ))}
      </div>
      <div className="paper pad tint">
        <div className="between">
          <h2>Export preview</h2>
          <div className="filters">
            {(['json', 'csv'] as const).map((f) => (
              <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <pre>{data[format]}</pre>
      </div>
      <div className="between">
        <p>Exports include unmasked details. Review them before sharing.</p>
        <button className="btn secondary" onClick={receipt}>
          Review receipt
        </button>
      </div>
    </div>
  );
}
export function Feedback({ id }: { id: string }) {
  const [kind, setKind] = useState<Parameters<typeof submitFeedback>[1]>(),
    [note, setNote] = useState(''),
    [state, setState] = useState('');
  return (
    <section className="paper pad">
      <h2>Was this review helpful?</h2>
      {state === 'ok' ? (
        <p role="status">Feedback saved for this review.</p>
      ) : (
        <>
          <div className="filters">
            {(
              [
                ['useful', 'Useful'],
                ['incorrect_match', 'Incorrect match'],
                ['could_not_verify', 'Could not verify'],
              ] as const
            ).map(([v, label]) => (
              <button key={v} aria-pressed={kind === v} onClick={() => setKind(v)}>
                {label}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            aria-label="Optional feedback"
            maxLength={300}
            placeholder="Optional note…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {state === 'error' && <p role="alert">Could not save feedback. Try again.</p>}
          <button
            className="btn small"
            disabled={!kind || state === 'saving'}
            onClick={async () => {
              if (kind) {
                setState('saving');
                try {
                  await submitFeedback(id, kind, note);
                  setState('ok');
                } catch {
                  setState('error');
                }
              }
            }}
          >
            Save feedback
          </button>
        </>
      )}
    </section>
  );
}

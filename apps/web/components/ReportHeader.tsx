'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Search, X } from 'lucide-react';
import { Brand } from './AppHeader';
import type { Report } from '../lib/schemas';
import { sourceName } from '../lib/evidence';

export default function ReportHeader({
  r,
  demo,
  view,
  inspect,
}: {
  r: Report;
  demo: boolean;
  view: string;
  inspect: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState('');
  const nav = [
    ['overview', 'Overview'],
    ['map', 'Evidence map'],
    ['findings', 'Findings (' + r.findings.length + ')'],
    ['sources', 'Source records (' + r.sources.length + ')'],
    ['questions', 'Unresolved questions (' + r.questions.length + ')'],
  ];
  const special = ['claims', 'export'].includes(view);
  function show() {
    setTerm('');
    dialog.current?.showModal();
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('[role="dialog"],dialog[open]')
      ) {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const options = [
    ...nav,
    ...(demo
      ? []
      : [
          ['claims', 'Edit claims'],
          ['export', 'Export report'],
        ]),
    ...r.sources.map((s) => ['source:' + s.id, sourceName(s)]),
  ].filter(([, label]) => label.toLowerCase().includes(term.trim().toLowerCase()));
  return (
    <>
      {demo && (
        <div className="warning">
          <div className="wrap between">
            <strong>FICTIONAL SAMPLE · Northbridge Applied Labs</strong>
            <a href="/demo">Return to guided demo</a>
          </div>
        </div>
      )}
      <div className="header dossier">
        <div className="wrap between">
          <div className="row">
            {special ? (
              <a href="#overview">
                <ArrowLeft /> Back to overview
              </a>
            ) : (
              <Brand />
            )}
            <code>
              {!special && <span className="long">DOSSIER　</span>}
              {r.id}
              {special && (
                <span className="long">　·　{view === 'claims' ? 'CLAIM VERIFICATION' : 'EXPORT'}</span>
              )}
            </code>
          </div>
          <div className="row">
            {view === 'claims' ? (
              <a href="#overview" className="btn small">
                Open evidence report
              </a>
            ) : (
              view !== 'export' && (
                <>
                  <button className="jump" aria-label="Jump to report section" onClick={show}>
                    <Search />
                    <span className="long">
                      Jump　<kbd>Ctrl K</kbd>
                    </span>
                  </button>
                  <Link href="/checks">
                    <ArrowLeft className="short" /> <span className="long">Review history</span>
                    <span className="short">History</span>
                  </Link>
                  {!demo && (
                    <a href="#export" className="btn small secondary" aria-label="Export">
                      <Download />
                      <span className="long">Export</span>
                    </a>
                  )}
                </>
              )
            )}
          </div>
        </div>
      </div>
      {!special && (
        <div className="tint">
          <nav className="wrap tabs">
            {nav.map(([key, name], i) => (
              <a key={key} href={'#' + key} aria-current={key === view ? 'page' : undefined}>
                <span className="long">{name}</span>
                <span className="short">
                  {['Overview', 'Map', 'Findings', 'Sources', 'Questions'][i]}
                </span>
              </a>
            ))}
          </nav>
        </div>
      )}
      <dialog className="paper pad jump-menu" aria-label="Jump to report section" ref={dialog}>
        <div className="between">
          <h2>Jump to</h2>
          <button onClick={() => dialog.current?.close()} aria-label="Close jump menu">
            <X />
          </button>
        </div>
        <input
          type="search"
          autoFocus
          aria-label="Search report sections and sources"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search sections or sources…"
        />
        {options.map(([key, name]) => (
          <button
            key={key}
            onClick={() => {
              dialog.current?.close();
              if (key.startsWith('source:')) inspect(key.slice(7));
              else window.location.hash = key;
            }}
          >
            {name}
          </button>
        ))}
        {!options.length && <p>No matches.</p>}
      </dialog>
    </>
  );
}

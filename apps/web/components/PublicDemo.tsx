'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, FlaskConical } from 'lucide-react';
import { CopyButton } from './ReviewTools';
import EvidenceDrawer from './EvidenceDrawer';
const sources = [
  [
    'Public job listing',
    'Meridian Civic Analytics is hiring a Summer Policy Data Intern. Pay: $28/hour, full-time. Apply at https://meridian-civic-careers.example.',
  ],
  [
    'Recruiter follow-up email',
    'Please confirm your seat within 24 hours by replying to hr.meridiancivic@outlook.com. The first two weeks are an unpaid orientation sprint before hourly billing begins.',
  ],
  [
    'Onboarding brief',
    'Confirm your seat within 24 hours. The internship offer letter will follow after confirmation.',
  ],
].map(([filename, excerpt], i) => ({
  filename,
  excerpt,
  id: 'SRC-D' + (i + 1),
  kind: 'user_supplied',
  status: 'supplied',
  url: null,
  detail: 'Fictional material for the public demo.',
  retrieved_at: '2026-12-26T14:20:00Z',
}));
const ledger = [
  ['Company', 'Meridian Civic Analytics (Fictional)', '1', 'Consistent'],
  ['Compensation', '$28/hr (listing) vs. unpaid 2-week sprint (email)', '2', 'Conflict'],
  ['Recruiter email', 'hr.meridiancivic@outlook.com', '2', 'Attention'],
  ['Application URL', 'meridian-civic-careers.example', '1', 'Supplied'],
  ['Start deadline', 'Confirm seat within 24 hours', '3', 'Noted'],
];
const questions = [
  [
    'Compensation',
    'Is the two-week orientation sprint compensated or covered by an academic credit agreement?',
  ],
  [
    'Organization',
    'Does Meridian Civic Analytics list this internship on an independently located official domain?',
  ],
  ['Timeline', 'Why is a 24-hour acceptance window required before a formal offer letter is issued?'],
];
const findings = [
  [
    'R-CONFLICT-01 · SRC-D1 vs SRC-D2',
    'Inconsistent information',
    'Paid hourly rate conflicts with unpaid onboarding clause',
    'The listing advertises $28/hour full-time. The follow-up email asks for a two-week evaluation before payroll enrollment.',
    'This does not establish bad faith. Ask for the orientation terms in writing before accepting.',
  ],
  [
    'R-DOMAIN-01 · SRC-D2',
    'Needs attention',
    'Personal webmail domain used for recruiter outreach',
    'The sender uses an Outlook address that differs from the application site’s domain.',
    'A separate mailbox can have a legitimate explanation. Check the contact against an official directory.',
  ],
];
export default function PublicDemo() {
  const [index, setIndex] = useState(1),
    [open, setOpen] = useState(false),
    [picked, setPicked] = useState<string[]>([]);
  const current = sources[index];
  return (
    <main className="sample">
      <div className="warning">
        <div className="wrap">
          <div className="row">
            <FlaskConical />
            <div>
              <strong>Fictional synthetic demo.</strong> The names, messages, links and documents below
              are fictional. Explore how RoleProof compares sources without saving a review.
            </div>
          </div>
          <span className="badge">FICTIONAL SAMPLE</span>
        </div>
      </div>
      <section className="dark mast">
        <div className="wrap between">
          <div>
            <small>Fictional dossier · DEMO-2026-01　 |　 3 synthetic inputs · 2 rules</small>
            <h1>Summer Policy Data Intern — Meridian Civic Analytics</h1>
            <p>
              Inspect the claims, compare conflicting terms across documents, and decide what to ask
              before replying.
            </p>
          </div>
          <div className="row">
            <button className="btn secondary small" onClick={() => setOpen(true)}>
              <ExternalLink /> Inspect provenance overlay
            </button>
            <Link href="/checks/new" className="btn small">
              Examine your own opportunity <ArrowRight />
            </Link>
          </div>
        </div>
      </section>
      <div className="wrap content split">
        <div className="stack">
          <section className="ruled">
            <div className="between">
              <h2>Extracted claims ledger</h2>
              <code>Click row to trace provenance</code>
            </div>
            <p>Select a claim to view its source excerpt.</p>
            <div className="paper demo-ledger">
              <div className="tint">
                <strong>Field</strong>
                <strong>Extracted value</strong>
                <strong>Source</strong>
                <strong>Status</strong>
              </div>
              {ledger.map(([field, value, n, status]) => (
                <button
                  key={field}
                  onClick={() => {
                    setIndex(Number(n) - 1);
                    if (window.innerWidth <= 920) setOpen(true);
                  }}
                  className={status === 'Conflict' ? 'highlight' : ''}
                >
                  <strong>{field}</strong>
                  <span>{value}</span>
                  <code>SRC-D{field === 'Compensation' ? '1, D2' : n}</code>
                  <span
                    className={
                      ['Conflict', 'Attention'].includes(status) ? 'badge ' + status.toLowerCase() : ''
                    }
                  >
                    {status}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="ruled">
            <div className="between">
              <h2>Rule-based observations</h2>
              <code>Deterministic rules · No fraud score</code>
            </div>
            {findings.map(([rule, status, title, text, limit], i) => (
              <article className={'paper pad ' + (i ? 'attention' : 'conflict')} key={rule}>
                <div className="between">
                  <code>{rule}</code>
                  <span className={'badge ' + (i ? 'attention' : 'conflict')}>{status}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <div className="paper tint">
                  <strong>What this does not establish. </strong>
                  {limit}
                </div>
              </article>
            ))}
          </section>
        </div>
        <aside className="stack">
          <section className="paper tint pad inspector">
            <div className="between">
              <small>Source excerpt inspector</small>
              <code>User-provided</code>
            </div>
            <div className="filters paper">
              {sources.map((s, i) => (
                <button key={s.id} aria-pressed={index === i} onClick={() => setIndex(i)}>
                  {s.id}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <div className="between">
                <h3>{current.filename}</h3>
                <time>26 Dec 2026</time>
              </div>
              <blockquote>“{current.excerpt}”</blockquote>
              <p>
                <strong>Provenance. </strong>
                {
                  [
                    'The listing supplies the hourly rate and application URL.',
                    'The email supplies the unpaid orientation terms and contact address.',
                    'The brief states the deadline for accepting a seat.',
                  ][index]
                }
              </p>
            </div>
          </section>
          <section className="paper pad">
            <div className="between">
              <h2>Unresolved questions</h2>
              <code>{picked.length} / 3 noted</code>
            </div>
            <p>Check off the questions you would ask before replying.</p>
            {questions.map(([topic, text], i) => (
              <label className="row question" key={topic}>
                <input
                  type="checkbox"
                  checked={picked.includes(text)}
                  onChange={(e) =>
                    setPicked(e.target.checked ? [...picked, text] : picked.filter((q) => q !== text))
                  }
                />
                <span>
                  <code>
                    Q-0{i + 1} · {topic.toUpperCase()}
                  </code>
                  {text}
                </span>
              </label>
            ))}
            <CopyButton text={(picked.length ? picked : questions.map((q) => q[1])).join('\n')}>
              Copy questions for recruiter reply
            </CopyButton>
          </section>
          <div className="between">
            <a href="#overview">Explore the Northbridge sample report →</a>
            <Link href="/checks/new?sample=1">Load synthetic example from Northstar Labs</Link>
          </div>
        </aside>
      </div>
      <EvidenceDrawer
        source={open ? current : null}
        sourceNumber={index + 1}
        onClose={() => setOpen(false)}
      />
    </main>
  );
}

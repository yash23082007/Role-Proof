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
const presets = [
  {
    id: 'telegram',
    label: 'Fake remote Telegram offer',
    dossier: 'DEMO-2026-01',
    heading: 'Summer Policy Data Intern — Meridian Civic Analytics',
    summary: 'Inspect the claims, compare conflicting terms across documents, and decide what to ask before replying.',
    sources: [
      ['Public job listing', 'Meridian Civic Analytics is hiring a Summer Policy Data Intern. Pay: $28/hour, full-time. Apply at https://meridian-civic-careers.example.'],
      ['Recruiter follow-up email', 'Please confirm your seat within 24 hours by replying to hr.meridiancivic@outlook.com. The first two weeks are an unpaid orientation sprint before hourly billing begins.'],
      ['Onboarding brief', 'Confirm your seat within 24 hours. The internship offer letter will follow after confirmation.'],
    ].map(([filename, excerpt], i) => ({
      filename, excerpt, id: 'SRC-D' + (i + 1), kind: 'user_supplied', status: 'supplied', url: null,
      detail: 'Fictional material for the public demo.', retrieved_at: '2026-12-26T14:20:00Z',
    })),
    ledger: [
      ['Company', 'Meridian Civic Analytics (Fictional)', '1', 'Consistent'],
      ['Compensation', '$28/hr (listing) vs. unpaid 2-week sprint (email)', '2', 'Conflict'],
      ['Recruiter email', 'hr.meridiancivic@outlook.com', '2', 'Attention'],
      ['Application URL', 'meridian-civic-careers.example', '1', 'Supplied'],
      ['Start deadline', 'Confirm seat within 24 hours', '3', 'Noted'],
    ],
    questions: [
      ['Compensation', 'Is the two-week orientation sprint compensated or covered by an academic credit agreement?'],
      ['Organization', 'Does Meridian Civic Analytics list this internship on an independently located official domain?'],
      ['Timeline', 'Why is a 24-hour acceptance window required before a formal offer letter is issued?'],
    ],
    findings: [
      ['R-CONFLICT-01 · SRC-D1 vs SRC-D2', 'Inconsistent information', 'Paid hourly rate conflicts with unpaid onboarding clause', 'The listing advertises $28/hour full-time. The follow-up email asks for a two-week evaluation before payroll enrollment.', 'This does not establish bad faith. Ask for the orientation terms in writing before accepting.'],
      ['R-DOMAIN-01 · SRC-D2', 'Needs attention', 'Personal webmail domain used for recruiter outreach', 'The sender uses an Outlook address that differs from the application site’s domain.', 'A separate mailbox can have a legitimate explanation. Check the contact against an official directory.'],
    ],
    provenanceNotes: [
      'The listing supplies the hourly rate and application URL.',
      'The email supplies the unpaid orientation terms and contact address.',
      'The brief states the deadline for accepting a seat.',
    ],
  },
  {
    id: 'india-fresher',
    label: 'Indian fresher internship scam',
    dossier: 'DEMO-2026-02',
    heading: 'Software Engineering Intern — Kaveri Tech Systems (Fictional)',
    summary: 'Spot refundable training deposits, Gmail outreach, and conflicting stipend claims before paying anything.',
    sources: [
      ['Campus WhatsApp forward', 'Kaveri Tech Systems is hiring freshers! Stipend: ₹35,000/month. Zero fees mentioned. Contact: hr.kaveritech.jobs@gmail.com.'],
      ['PDF offer letter', 'Selected candidates must pay a ₹2,500 refundable training deposit via UPI before onboarding. Stipend: ₹18,000/month after 1 month.'],
      ['Portal link', 'Apply at https://kaveri-careers-apply.example/fresher-2026. Guaranteed placement after training.'],
    ].map(([filename, excerpt], i) => ({
      filename, excerpt, id: 'SRC-D' + (i + 1), kind: 'user_supplied', status: 'supplied', url: null,
      detail: 'Fictional material for the public demo.', retrieved_at: '2026-12-26T14:20:00Z',
    })),
    ledger: [
      ['Company', 'Kaveri Tech Systems (Fictional)', '1', 'Consistent'],
      ['Compensation', '₹35,000/month (WhatsApp) vs. ₹18,000/month (PDF)', '2', 'Conflict'],
      ['Payment / fee', '₹2,500 refundable training deposit via UPI', '2', 'Attention'],
      ['Recruiter email', 'hr.kaveritech.jobs@gmail.com', '1', 'Attention'],
      ['Application URL', 'kaveri-careers-apply.example', '3', 'Supplied'],
    ],
    questions: [
      ['Payment', 'Why is a ₹2,500 refundable training deposit requested before onboarding?'],
      ['Compensation', 'Which stipend is current: ₹35,000/month in the forward or ₹18,000/month in the PDF?'],
      ['Contact', 'Can you confirm this role from an official company email domain?'],
    ],
    findings: [
      ['R-PAYMENT-01 · SRC-D2', 'Needs attention', 'A payment or deposit is mentioned', 'The offer letter requests a ₹2,500 refundable training deposit via UPI before onboarding.', 'In India, do not pay deposits for jobs; if money was sent, call 1930 or report at cybercrime.gov.in.'],
      ['R-EMAIL-01 · SRC-D1', 'Needs attention', 'A personal email provider is listed', 'The contact uses a personal Gmail address alongside a separate application domain (R-DOMAIN-01 also fires).', 'Confirm recruiter authorization directly through an official company contact.'],
    ],
    provenanceNotes: [
      'The WhatsApp forward claims ₹35,000/month and uses a Gmail address.',
      'The PDF offer letter introduces a ₹2,500 UPI training deposit and lower stipend.',
      'The link uses a separate lookalike domain with a guaranteed-placement claim.',
    ],
  },
  {
    id: 'legit-ats',
    label: 'Subdomain ATS (consistent)',
    dossier: 'DEMO-2026-03',
    heading: 'Junior Data Analyst — Acme Logistics (Fictional)',
    summary: 'See how eTLD+1 matching avoids false domain alarms when a company uses a legitimate subdomain ATS.',
    sources: [
      ['Official careers URL', 'Acme Logistics is hiring a Junior Data Analyst in Bengaluru. Apply at https://jobs.acme-logistics.example/roles/42. No fee is required.'],
      ['Recruiter email', 'Hi, please reach out to careers@acme-logistics.example with any questions. Compensation: ₹8 LPA.'],
    ].map(([filename, excerpt], i) => ({
      filename, excerpt, id: 'SRC-D' + (i + 1), kind: 'user_supplied', status: 'supplied', url: null,
      detail: 'Fictional material for the public demo.', retrieved_at: '2026-12-26T14:20:00Z',
    })),
    ledger: [
      ['Company', 'Acme Logistics (Fictional)', '1', 'Consistent'],
      ['Application URL', 'jobs.acme-logistics.example', '1', 'Consistent'],
      ['Recruiter email', 'careers@acme-logistics.example', '2', 'Consistent'],
      ['Compensation', '₹8 LPA', '2', 'Supplied'],
      ['Payment / fee', 'No fee is required', '1', 'Consistent'],
    ],
    questions: [
      ['Recruiter', 'Who at Acme Logistics can independently confirm the recruiter’s authorization?'],
      ['Details', 'Can you share the written offer terms and reporting manager before joining?'],
    ],
    findings: [
      ['R-PAYMENT-01 · SRC-D1', 'Consistent', 'The text denies a fee or deposit requirement', 'No fee is requested across the supplied sources, and jobs.acme-logistics.example matches acme-logistics.example (eTLD+1).', 'Absence of matching flags does not prove safety.'],
      ['R-AUTH-01 · Open', 'Open', 'Recruiter authorization remains open', 'Independent employer verification was not performed in this static demo.', 'Always verify through an independently located official channel.'],
    ],
    provenanceNotes: [
      'The careers page uses the subdomain jobs.acme-logistics.example and denies any fee.',
      'The recruiter email shares the same registered domain (eTLD+1).',
    ],
  },
];

export default function PublicDemo() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [index, setIndex] = useState(1),
    [open, setOpen] = useState(false),
    [picked, setPicked] = useState<string[]>([]);
  const preset = presets[presetIdx];
  const { sources, ledger, questions, findings, provenanceNotes } = preset;
  const current = sources[Math.min(index, sources.length - 1)];
  const selectPreset = (i: number) => {
    setPresetIdx(i);
    setIndex(Math.min(1, presets[i].sources.length - 1));
    setPicked([]);
  };
  return (
    <main className="sample">
      <div className="warning">
        <div className="wrap">
          <div className="row">
            <FlaskConical />
            <div>
              <strong>Fictional synthetic demo.</strong> The names, messages, links and documents below
              are fictional. Explore how Offerstet compares sources without saving a review.
            </div>
          </div>
          <span className="badge">FICTIONAL SAMPLE</span>
        </div>
      </div>
      <section className="dark mast">
        <div className="wrap between">
          <div>
            <small>Fictional dossier · {preset.dossier}　 |　 {sources.length} synthetic inputs · {findings.length} rules</small>
            <h1>{preset.heading}</h1>
            <p>{preset.summary}</p>
            <div className="row" style={{ marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              {presets.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={presetIdx === i ? 'btn small' : 'btn secondary small'}
                  aria-pressed={presetIdx === i}
                  onClick={() => selectPreset(i)}
                >
                  {p.label}
                </button>
              ))}
            </div>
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
                {provenanceNotes[Math.min(index, provenanceNotes.length - 1)]}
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

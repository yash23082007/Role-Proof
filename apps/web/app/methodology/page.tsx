'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ruleMeta } from '../../lib/formatters';
const rules = ['CONFLICT', 'PAYMENT', 'DOMAIN', 'EMAIL', 'PROMISE', 'SOURCE', 'AUTH', 'SCOPE'];
const headings = [
  'What gets extracted',
  'Rule catalog',
  'Source records',
  'Limits of the review',
  'Unresolved questions',
];
export default function Methodology() {
  const [active, setActive] = useState('CONFLICT');
  const id = 'R-' + active + '-01',
    meta = ruleMeta(id);
  return (
    <main>
      <div className="dark mast">
        <div className="wrap between">
          <div>
            <small>Methodology · Version 0.1.0</small>
            <h1>How RoleProof examines evidence without guessing.</h1>
            <p>
              RoleProof uses text patterns and a fixed set of rules. It does not predict fraud or assign
              a safety score.
            </p>
          </div>
          <code className="mast-key">
            11 CLAIM FIELDS
            <br />8 REVIEW RULES
            <br />0 FRAUD SCORES
          </code>
        </div>
      </div>
      <div className="wrap content method">
        <aside className="paper pad tint">
          <small>Index of principles</small>
          {headings.map((h, i) => (
            <a key={h} href={'#section-' + i}>
              0{i + 1}. {h}
            </a>
          ))}
        </aside>
        <article className="stack">
          <section id="section-0">
            <small>01 · Extraction</small>
            <h2>What gets extracted from supplied materials</h2>
            <p>
              Text and supported files are checked for eleven fields. Inspect the source and correct a
              value if the extractor misses something.
            </p>
            <div className="fields">
              {[
                'Company',
                'Role title',
                'Location',
                'Work mode',
                'Compensation',
                'Deadline',
                'Application URL',
                'Contact email',
                'Payment terms',
                'Experience',
                'Major promise',
              ].map((name, i) => (
                <code className="paper tint" key={name}>
                  {String(i + 1).padStart(2, '0')}. {name}
                </code>
              ))}
            </div>
          </section>
          <section className="ruled" id="section-1">
            <small>02 · Interactive rule catalog</small>
            <h2>How rule IDs work</h2>
            <p>Choose a rule to see what triggers it and what the result can establish.</p>
            <div className="filters">
              {rules.map((rule) => (
                <button key={rule} aria-pressed={rule === active} onClick={() => setActive(rule)}>
                  {rule}
                </button>
              ))}
            </div>
            <div className="paper pad">
              <code>{id}</code>
              <h3>{meta.trigger}</h3>
              <p className="note">{meta.doesNotImply}</p>
            </div>
          </section>
          <section id="section-2" className="ruled">
            <small>03 · Provenance</small>
            <h2>Source records &amp; origin labels</h2>
            <p>
              Each source record identifies supplied text, an uploaded document or a public URL. Page
              retrieval is optional. Failed requests leave a record of what could not be checked.
              Excerpts cover up to 500 characters, so some extracted details may fall outside the visible
              text.
            </p>
          </section>
          <section id="section-3" className="ruled">
            <small>04 · Limits of the review</small>
            <h2>What RoleProof establishes and what remains unverified</h2>
            <div className="paper ledger compare">
              <div className="tint">
                <strong>What RoleProof records</strong>
                <strong>What it cannot prove</strong>
              </div>
              <div>
                <span>Different compensation amounts or dates</span>
                <span>Which terms are current</span>
              </div>
              <div>
                <span>Email and application domains</span>
                <span>Who is authorized to recruit</span>
              </div>
              <div>
                <span>Pre-start fee or deposit language</span>
                <span>Intent or overall safety</span>
              </div>
            </div>
            <p>
              Company names, locations, compensation and deadlines are compared across documents. A
              difference may reflect a revision or an extraction error. Editing a claim recalculates
              rules while retaining differences found in the original documents.
            </p>
            <p>
              Public pages cannot establish ownership, recruiter authority or intent. A payment request
              alone cannot establish wrongdoing.
            </p>
          </section>
          <section id="section-4" className="ruled">
            <small>05 · Follow-up</small>
            <h2>Why unanswered questions stay visible</h2>
            <p className="note">
              Use the questions to confirm terms in writing and check identities through a contact you
              locate independently.
            </p>
            <Link href="/demo">Explore a fictional report →</Link>
          </section>
        </article>
      </div>
    </main>
  );
}

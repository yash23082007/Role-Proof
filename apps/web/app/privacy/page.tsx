'use client';
import { useState } from 'react';
import Link from 'next/link';
const rows = [
  [
    'Inputs',
    'Paste up to 30,000 characters across text tabs and attach up to three PDF, TXT, PNG or JPEG files of 5 MB each.',
  ],
  [
    'Processing',
    'The API reads documents and extracts text. It discards original upload bytes. Short messages may appear in full in saved excerpts.',
  ],
  [
    'Storage',
    'The machine running the API stores claims, edits, filenames, URLs, excerpts, findings, review events and feedback in SQLite. The app does not encrypt this database.',
  ],
  [
    'Retrieval',
    'Public page retrieval is off by default. When enabled and selected, the server requests the URLs you supply. Avoid private links or URLs containing access tokens.',
  ],
  [
    'Deletion',
    'Delete a review from history or its report to remove its records from the database. Copies you exported or shared remain outside RoleProof.',
  ],
];
const checklist = [
  'Remove passport, tax and government ID numbers',
  'Remove account and payment card details',
  'Remove home addresses and private phone numbers',
  'Keep relevant job terms and business contact details',
];
export default function Privacy() {
  const [checked, setChecked] = useState<string[]>([]);
  return (
    <main>
      <section className="mast dark">
        <div className="wrap between">
          <div>
            <small>Architecture &amp; data handling</small>
            <h1>Privacy, storage, and system boundaries.</h1>
            <p>See what RoleProof processes, which details it keeps and who can access saved reports.</p>
          </div>
          <code className="mast-key">
            SQLITE STORAGE
            <br />
            OPTIONAL RETRIEVAL
            <br />
            JSON &amp; CSV EXPORTS
          </code>
        </div>
      </section>
      <div className="wrap content stack">
        <div className="warning pad">
          <h3>Important storage notice</h3>There are no user accounts.{' '}
          {process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true'
            ? 'Access depends on a browser cookie that expires 30 days after your first review. Expiry or clearing cookies removes access but leaves reports on the server. Export reports you need and delete them before clearing cookies.'
            : 'Anyone with access to this server can read, change or remove reports.'}{' '}
          {process.env.NEXT_PUBLIC_SHARED_DEMO === 'true'
            ? 'Use fictional material only.'
            : 'Remove personal and confidential details before submitting.'}
        </div>
        <div className="split">
          <section>
            <h2>Data handling &amp; retention</h2>
            <div className="paper ledger">
              <div className="tint">
                <strong>Stage</strong>
                <strong>System behavior</strong>
              </div>
              {rows.map(([label, text], i) => (
                <div key={label}>
                  <strong>
                    0{i + 1} · {label}
                  </strong>
                  <span>{text}</span>
                </div>
              ))}
            </div>
            <h3>Synthetic demonstration data</h3>
            <p>
              The <Link href="/demo">public demo</Link> uses fictional records. Creating a new review
              from a sample saves a separate report.
            </p>
          </section>
          <aside className="paper pad tint">
            <div className="between">
              <small>Before you submit</small>
              <code>{checked.length} / 4 checked</code>
            </div>
            <h2>Redaction checklist</h2>
            <p>
              Review your materials before starting. Checking an item here does not modify your files.
            </p>
            {checklist.map((item) => (
              <label className="question row" key={item}>
                <input
                  type="checkbox"
                  checked={checked.includes(item)}
                  onChange={(e) =>
                    setChecked(e.target.checked ? [...checked, item] : checked.filter((v) => v !== item))
                  }
                />
                {item}
              </label>
            ))}
            <Link href="/checks/new" className="btn wide">
              Start a review
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}

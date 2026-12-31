'use client';
import { useState, useEffect, useRef } from 'react';
import { FileUp, FileText, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createCheck, getServiceStatus } from '../lib/api';
import AnalysisProgress from './AnalysisProgress';
import { demoText } from '../lib/demo-data';

const labels = ['Job listing text', 'Recruiter message', 'Offer details'];
export default function ArtifactInput({ sample }: { sample: boolean }) {
  const router = useRouter();
  const [texts, setTexts] = useState([sample ? demoText : '', '', '']),
    [tab, setTab] = useState(0),
    [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState(''),
    [extra, setExtra] = useState(''),
    [available, setAvailable] = useState(false),
    [retrieve, setRetrieve] = useState(false);
  const [error, setError] = useState(''),
    [fileError, setFileError] = useState(''),
    [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [serviceError, setServiceError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getServiceStatus()
      .then((v) => {
        if (!active) return;
        setAvailable(v.url_fetch_enabled);
        setServiceError('');
      })
      .catch((e) => {
        if (active) setServiceError(e.message || 'The review service is unavailable.');
      });
    return () => { active = false; };
  }, [retry]);
  const count = texts.filter((t) => t.trim()).length,
    length = Array.from(texts.join('')).length;
  const urls = extra
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  function add(incoming: File[]) {
    if (incoming.length + files.length > 3)
      return setFileError('Choose up to three files. Remove an attachment first.');
    if (incoming.some((f) => !f.size || f.size > 5242880 || !/\.(pdf|txt|jpe?g|png)$/i.test(f.name)))
      return setFileError('Choose nonempty PDF, TXT, PNG or JPEG files up to 5 MB each.');
    setFiles([...files, ...incoming]);
    setFileError('');
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (length > 30000) return setError('Use up to 30,000 characters across all tabs.');
    if (urls.length > 3) return setError('Enter up to three additional URLs.');
    if ([url.trim(), ...urls].filter(Boolean).some((s) => {
      try {
        const parsed = new URL(s);
        return s.length > 2048 || !['http:', 'https:'].includes(parsed.protocol) ||
          !!(parsed.username || parsed.password || parsed.port);
      } catch {
        return true;
      }
    })) return setError('Use complete HTTP or HTTPS links without credentials or custom ports.');
    setError('');
    setBusy(true);
    try {
      const report = await createCheck({
        text: texts[0].trim(),
        recruiter_message: texts[1].trim(),
        offer_details: texts[2].trim(),
        files,
        listing_url: url.trim(),
        source_urls: urls,
        retrieve_urls: available && retrieve,
      });
      router.replace('/checks/' + report.id + '#claims');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed. Try again.');
      setBusy(false);
    }
  }
  if (busy)
    return (
      <AnalysisProgress
        id="New opportunity review"
        stage="upload"
        detail={count + ' text blocks · ' + files.length + ' attachments'}
      />
    );
  return (
    <main className="intake">
      <section className="dark mast">
        <div className="wrap">
          <small>Case intake · New opportunity review</small>
          <h1>Let’s examine the opportunity.</h1>
          <p>
            Supply the text or documents you received. Include what you have. You can fill in missing
            details after extraction.
          </p>
        </div>
      </section>
      <form className="wrap content intake-grid" onSubmit={submit}>
        <fieldset className="stack" disabled={busy}>
          <section className="paper">
            <div className="tabs tint">
              {labels.map((label, i) => (
                <button key={label} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>
                  <span className="long">{label}</span>
                  <span className="short">{['Listing', 'Recruiter msg', 'Offer'][i]}</span>
                  {texts[i].trim() ? ' •' : ''}
                </button>
              ))}
              <code className="desktop">{count} of 3 tabs populated</code>
            </div>
            <div className="pad">
              <label htmlFor="material">Paste {labels[tab].toLowerCase()}</label>
              <textarea
                id="material"
                rows={7}
                value={texts[tab]}
                placeholder={'Paste ' + labels[tab].toLowerCase() + '…'}
                onChange={(e) => setTexts(texts.map((v, i) => (i === tab ? e.target.value : v)))}
              />
              <div className="between">
                <span>Each tab becomes a separate source.</span>
                <code>{length} / 30,000</code>
              </div>
              {!count && (
                <button
                  className="link"
                  type="button"
                  onClick={() => {
                    setTexts([demoText, '', '']);
                    setTab(0);
                  }}
                >
                  Insert synthetic example
                </button>
              )}
            </div>
          </section>
          <section className="ruled">
            <div className="between">
              <h2>
                <span className="long">Document &amp; screenshot attachments</span>
                <span className="short">Attachments</span>
              </h2>
              <code>{files.length} / 3 files</code>
            </div>
            <p>
              PDF, UTF-8 text, PNG or JPEG. Up to 5 MB each. Check extracted screenshot text against the
              original.
            </p>
            <div
              className="drop tint"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) add(Array.from(e.dataTransfer.files));
              }}
            >
              <input
                hidden
                type="file"
                ref={fileRef}
                multiple
                accept=".pdf,.txt,.png,.jpg,.jpeg"
                onChange={(e) => {
                  add(Array.from(e.target.files || []));
                  e.target.value = '';
                }}
              />
              <button type="button" onClick={() => fileRef.current?.click()}>
                <FileUp /> Drop files here or <u>choose files</u>
              </button>
              <button
                type="button"
                className="link"
                onClick={() =>
                  add([
                    new File(
                      ['Northstar Labs is hiring a Product Design Intern. Stipend: ₹48,000 per month.'],
                      'Sample-offer.txt',
                      { type: 'text/plain' },
                    ),
                  ])
                }
              >
                Add sample offer letter (.txt)
              </button>
            </div>
            {fileError && <p role="alert">{fileError}</p>}
            {files.map((file, i) => (
              <div key={i} className="paper between file">
                <div>
                  <FileText />{' '}
                  <span>
                    {file.name}
                    <code>
                      {Math.ceil(file.size / 1024)} KB ·{' '}
                      {/\.(png|jpe?g)$/i.test(file.name)
                        ? 'Image · Ready for OCR'
                        : 'Document · Ready for text extraction'}
                    </code>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={'Remove ' + file.name}
                  onClick={() => {
                    setFiles(files.filter((_, j) => i !== j));
                    setFileError('');
                  }}
                >
                  <X />
                </button>
              </div>
            ))}
          </section>
          <section className="ruled">
            <div className="between">
              <h2>Public source URLs</h2>
              <label>
                <input
                  type="checkbox"
                  checked={retrieve}
                  disabled={!available}
                  onChange={(e) => setRetrieve(e.target.checked)}
                />{' '}
                Enable retrieval
              </label>
            </div>
            <p>
              {available
                ? 'Optional. Enable retrieval to include public page text.'
                : 'Retrieval is disabled on this server. URLs are saved as references. Paste relevant page text above.'}
            </p>
            <label>
              Public job or company page
              <input
                type="url"
                placeholder="https://"
                maxLength={2048}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <details>
              <summary>More source links</summary>
              <label>
                Other official source links
                <textarea
                  rows={2}
                  value={extra}
                  placeholder="Up to three URLs, one per line"
                  onChange={(e) => setExtra(e.target.value)}
                />
              </label>
            </details>
          </section>
        </fieldset>
        <aside>
          <section className="paper pad tint">
            <h2>Review summary</h2>
            <dl className="stats">
              <dt>Supplied text blocks</dt>
              <dd>{count}</dd>
              <dt>Attached files</dt>
              <dd>
                {files.length} ({(files.reduce((t, f) => t + f.size, 0) / 1048576).toFixed(2)} MB)
              </dd>
              <dt>Public URL retrieval</dt>
              <dd>{retrieve ? 'Enabled' : 'Disabled'}</dd>
            </dl>
            {error && <p role="alert">{error}</p>}
            {serviceError && (
              <p role="alert">
                {serviceError}{' '}
                <button type="button" className="link" onClick={() => setRetry((v) => v + 1)}>
                  Retry connection
                </button>
              </p>
            )}
            <button
              className="btn wide"
              disabled={busy || !!serviceError || !(count || files.length || url.trim() || urls.length)}
            >
              {busy ? 'Processing materials…' : 'Extract claims & continue'}
            </button>
            <p role="status">
              {busy
                ? 'Reading your materials and preparing the review.'
                : 'Next, inspect extracted details and correct any mistakes before opening the report.'}
            </p>
          </section>
          <p className="note">
            <strong>Storage notice</strong>
            {process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true' &&
              ' Access relies on a 30-day browser cookie. Clearing cookies removes access.'}
            <br />
            Reports are saved in SQLite without private accounts or encryption at rest. Remove sensitive
            information before submitting. Original file bytes are discarded after extraction.
          </p>
        </aside>
      </form>
    </main>
  );
}

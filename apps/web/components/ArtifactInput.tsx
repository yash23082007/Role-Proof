'use client';

import { useRef, useState, type FormEvent } from 'react';
import AnalysisProgress from './AnalysisProgress';
import { demoText } from '../lib/demo-data';

export type ArtifactForm = { text: string; listingUrl: string; sourceUrls: string; files: File[] };

export default function ArtifactInput({ busy, error, onSubmit, initialText = '', progressStage }: {
  busy: boolean; error: string; onSubmit: (value: ArtifactForm) => Promise<void>; initialText?: string; progressStage?: string;
}) {
  const [text, setText] = useState(initialText);
  const [listingUrl, setListingUrl] = useState('');
  const [sourceUrls, setSourceUrls] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSubmit({ text, listingUrl, sourceUrls, files });
  }

  return <form className="artifact-form" onSubmit={submit}>
    <div className="form-heading"><div><span className="eyebrow">NEW REVIEW</span><h1>Bring the opportunity into focus.</h1><p>Share only what you need to check. You can combine a link, message, and document.</p></div><button type="button" className="text-button" onClick={() => setText(demoText)}>Load synthetic example <span aria-hidden="true">↗</span></button></div>
    <label className="field-label" htmlFor="listing-url">Public job or company page <span>Optional</span></label>
    <div className="url-field"><span aria-hidden="true">↗</span><input id="listing-url" type="url" placeholder="https://company.com/careers/role" value={listingUrl} onChange={e => setListingUrl(e.target.value)} /></div>
    <p className="field-help">Public link retrieval is off in the default configuration. Paste page text, or enable retrieval in the API environment after reviewing the SSRF protections.</p>
    <label className="field-label" htmlFor="source-urls">Other official source links <span>Optional · up to 3</span></label>
    <textarea id="source-urls" className="compact-textarea" placeholder="Paste one official company or careers URL per line" value={sourceUrls} onChange={e => setSourceUrls(e.target.value)} rows={2}/>
    <label className="field-label" htmlFor="artifact-text">Listing, recruiter message, or offer details <span>Optional</span></label>
    <textarea id="artifact-text" className="main-textarea" placeholder="Paste the text you want to review…" value={text} onChange={e => setText(e.target.value)} rows={8}/>
    <div className="upload-row"><div><strong>Attach an artifact</strong><p>PDF, text, PNG, or JPEG · up to 5 MB each</p></div><button type="button" className="button button-secondary" onClick={() => fileRef.current?.click()}>Choose files</button><input ref={fileRef} className="visually-hidden" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg" multiple onChange={e => setFiles(Array.from(e.target.files || []).slice(0, 3))}/></div>
    {files.length > 0 && <div className="selected-files">{files.map(file => <span key={`${file.name}-${file.lastModified}`}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(current => current.filter(item => item !== file))}>×</button></span>)}</div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <AnalysisProgress active={busy} stage={progressStage}/>
    <div className="submit-row"><p>By continuing, you confirm you’re allowed to review these materials. Uploaded files are processed for extraction and not retained.</p><button className="button button-primary" disabled={busy || (!text.trim() && !listingUrl.trim() && !files.length && !sourceUrls.trim())}>{busy ? 'Checking…' : 'Create evidence review'} <span aria-hidden="true">→</span></button></div>
  </form>;
}

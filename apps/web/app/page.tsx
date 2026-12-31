import Link from 'next/link';
import { ArrowRight, FileText, Globe, FileSearch } from 'lucide-react';
import EvidenceBoard from '../components/EvidenceBoard';
const steps = [
  [
    'Supply what you received',
    'Paste a job listing, recruiter message or offer summary. Add up to three documents or screenshots.',
  ],
  [
    'Inspect & correct claims',
    'Check the employer, pay, dates and contact details against the originals. Correct anything the extractor missed.',
  ],
  [
    'Trace rules & sources',
    'Follow each finding to its rule and supporting excerpt. Compare different versions of the same offer.',
  ],
  [
    'Carry open questions forward',
    'Choose what to ask the recruiter and what to confirm through an independent channel.',
  ],
];
export default function Home() {
  return (
    <main>
      <section className="wrap hero pair">
        <div className="intro">
          <span className="kicker">Evidence before opportunity</span>
          <h1>Before you say yes, know what you’re looking at.</h1>
          <p className="lead">
            Examine job listings, internship offers, and recruiter messages through structured claims,
            verbatim excerpts, and unanswered questions.
          </p>
          <p className="note">
            RoleProof never issues fraud scores or safety verdicts. It organizes what the supplied
            documents actually support and highlights what still needs independent verification.
          </p>
          <div className="row actions">
            <Link className="btn" href="/checks/new">
              Review an opportunity
            </Link>
            <Link className="btn black" href="/demo#overview">
              <FileSearch />
              <span className="long">Open evidence lens</span>
              <span className="short">Explore sample report</span>
            </Link>
          </div>
        </div>
        <EvidenceBoard />
      </section>
      <section className="band tint" id="how">
        <div className="wrap">
          <div className="between line-title">
            <h2>Look closer. Follow the evidence. Know what remains unverified.</h2>
            <p>
              Four steps take you from the original message to a list of questions you can ask before
              accepting an offer.
            </p>
          </div>
          <div className="steps">
            {steps.map(([title, body], i) => (
              <article key={title}>
                <span>0{i + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap band split">
        <div>
          <h2>Every claim stays anchored to its source.</h2>
          <p className="lead">
            Whether an opportunity arrives through a campus portal, an email or a screenshot, you can see
            which details came from you and which came from public pages.
          </p>
        </div>
        <div className="pair steps">
          <article>
            <h3>
              <FileText /> Supported text &amp; files
            </h3>
            <p>Listings, recruiter messages and offer terms</p>
            <p>PDF documents and UTF-8 text files</p>
            <p>PNG and JPEG screenshots with OCR</p>
            <p>Up to 3 attachments, 5 MB each</p>
          </article>
          <article>
            <h3>
              <Globe /> Optional public URL retrieval
            </h3>
            <p>
              Retrieval is off by default. When enabled, RoleProof can read a limited set of public
              pages. Ownership stays unverified. If a page is unavailable, you can paste its text
              directly.
            </p>
          </article>
        </div>
      </section>
      <section className="band tint">
        <div className="wrap pair explain">
          <article>
            <h2>What can a finding tell you?</h2>
            <p>
              A personal email address, different domain or payment request can have an ordinary
              explanation. Inspect the rule and its evidence before drawing a conclusion.
            </p>
            <Link href="/methodology">
              Read the full methodology <ArrowRight />
            </Link>
          </article>
          <article>
            <h2>How are your reports stored?</h2>
            <p>
              Reports stay in the server’s SQLite database until deleted. Access depends on the server’s
              history settings. You can export JSON or CSV files and remove saved reviews from history.
            </p>
            <Link href="/privacy">
              Review privacy &amp; trust details <ArrowRight />
            </Link>
          </article>
        </div>
      </section>
      <section className="band dark">
        <div className="wrap between">
          <div>
            <small>Ready to examine</small>
            <h2>Ready to examine an opportunity?</h2>
            <p className="lead">
              Start a review or inspect a fictional report to see how the evidence fits together.
            </p>
          </div>
          <div className="row actions">
            <Link className="btn" href="/checks/new">
              Review an opportunity
            </Link>
            <Link className="btn outline" href="/demo">
              Explore public demo
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

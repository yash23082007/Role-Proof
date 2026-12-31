import Link from 'next/link';
import { Circle, CircleCheck, LoaderCircle } from 'lucide-react';
import { Brand } from './AppHeader';
const steps = [
  ['upload', 'Input received', 'Read pasted text and check attachment limits.'],
  ['queued', 'Document text extracted', 'Prepare text from attachments and screenshots.'],
  [
    'retrieving_sources',
    'Source records organized',
    'Record supplied sources and check requested public pages.',
  ],
  ['extracting_claims', 'Claims identified', 'Find company, pay, dates, and contact details.'],
  ['evaluating_rules', 'Findings calculated', 'Compare individual claims across sources.'],
  ['persisting_report', 'Evidence report saved', 'Save the review and prepare questions for follow-up.'],
];
export default function AnalysisProgress({
  id,
  stage,
  detail,
  events = [],
}: {
  id: string;
  stage?: string;
  detail?: string;
  events?: { id: number; stage: string; created_at: string }[];
}) {
  const index = Math.max(
    0,
    steps.findIndex(([key]) => key === (stage === 'source_retrieval' ? 'retrieving_sources' : stage)),
  );
  return (
    <main className="processing">
      <div className="header dossier">
        <div className="wrap between">
          <Brand />
          <code>CASE INTAKE · {id}</code>
        </div>
      </div>
      <div className="wrap content split">
        <section className="paper pad" role="status">
          <div className="between">
            <small>Extraction pipeline</small>
            <code className="badge">Stage {index + 1} / 6</code>
          </div>
          <h1>{stage ? 'Organizing supplied evidence' : 'Loading review…'}</h1>
          <p>{detail || 'Stages update as the server processes your review.'}</p>
          <ol className="paper">
            {steps.map(([key, name, explain], i) => (
              <li className={index === i ? 'tint' : ''} key={key}>
                {index > i ? <CircleCheck /> : index === i ? <LoaderCircle /> : <Circle />}
                <div>
                  <h3>
                    0{i + 1}. {name}
                  </h3>
                  <p>{explain}</p>
                </div>
                <code>{index > i ? 'Complete' : index === i ? 'In progress' : 'Queued'}</code>
              </li>
            ))}
          </ol>
          <Link href="/checks">Return to review history</Link>
        </section>
        <aside className="paper pad tint">
          <small>Extraction audit log</small>
          <pre>
            {events.length
              ? events
                  .map((e) => '[' + e.created_at.slice(11, 19) + ' UTC] ' + e.stage.replaceAll('_', ' '))
                  .join('\n\n')
              : stage === 'upload'
                ? 'Submitting supplied materials…'
                : 'Reading saved stages…'}
          </pre>
          <p>Next, inspect the extracted claims and correct any mistakes.</p>
        </aside>
      </div>
    </main>
  );
}

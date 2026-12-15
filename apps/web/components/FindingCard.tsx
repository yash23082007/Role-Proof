import type { Finding } from "../lib/schemas";
import { findingTone, ruleMeta, stateLabel } from "../lib/formatters";

export default function FindingCard({
  finding,
  sourceLabel,
  onEvidence,
}: {
  finding: Finding;
  sourceLabel?: string;
  onEvidence: (id: string, highlight?: string) => void;
}) {
  const meta = ruleMeta(finding.rule_id);
  return (
    <article
      className={`finding-card tone-${findingTone(finding.state)}`}
      data-rule-id={finding.rule_id}
    >
      <div className="finding-top">
        <span className="state-pill">{stateLabel(finding.state)}</span>
        <code>{finding.rule_id}</code>
      </div>
      <h3>{finding.title}</h3>
      <p>{finding.explanation}</p>
      <blockquote>{finding.evidence}</blockquote>
      <div className="finding-actions">
        {finding.source_id ? (
          <button
            type="button"
            className="inline-link"
            onClick={() => onEvidence(finding.source_id!, finding.evidence)}
          >
            Trace in {sourceLabel || "source"} <span aria-hidden="true">↗</span>
          </button>
        ) : (
          <span className="tiny-note">No direct source excerpt linked</span>
        )}
      </div>
      <details className="rule-trace">
        <summary>Why this fired</summary>
        <dl className="trace-grid">
          <dt>Rule</dt>
          <dd><code>{finding.rule_id}</code> · {meta.trigger}</dd>
          <dt>Does not imply</dt>
          <dd>{meta.doesNotImply}</dd>
        </dl>
      </details>
    </article>
  );
}

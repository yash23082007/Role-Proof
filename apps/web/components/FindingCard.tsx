import type { Finding } from "../lib/schemas";
import { findingTone, stateLabel } from "../lib/formatters";

export default function FindingCard({
  finding,
  onEvidence,
}: {
  finding: Finding;
  onEvidence: (id: string | null) => void;
}) {
  return (
    <article className={`finding-card tone-${findingTone(finding.state)}`}>
      <div className="finding-top">
        <span className="state-pill">{stateLabel(finding.state)}</span>
        <code>{finding.rule_id}</code>
      </div>
      <h3>{finding.title}</h3>
      <p>{finding.explanation}</p>
      <blockquote>{finding.evidence}</blockquote>
      <button
        className="inline-link"
        onClick={() => onEvidence(finding.source_id)}
      >
        View evidence source <span aria-hidden="true">↗</span>
      </button>
    </article>
  );
}

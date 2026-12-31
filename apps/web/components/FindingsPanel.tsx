import FindingCard from './FindingCard';
import { stateLabel } from '../lib/formatters';
import type { Finding } from '../lib/schemas';

export default function FindingsPanel({
  findings,
  findingFilter,
  onFilterChange,
  sourceLabelsById,
  onEvidence,
}: {
  findings: Finding[];
  findingFilter: string;
  onFilterChange: (next: string) => void;
  sourceLabelsById: Record<string, string>;
  onEvidence: (id: string, highlight?: string) => void;
}) {
  const filteredFindings =
    findingFilter === 'all' ? findings : findings.filter((item) => item.state === findingFilter);
  const availableStates = ['attention', 'conflict', 'open', 'consistent'].filter((state) =>
    findings.some((item) => item.state === state),
  );

  return (
    <section className="panel findings-panel" aria-label="Rule findings">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">WHAT TO REVIEW</span>
          <h2>Findings &amp; open questions</h2>
        </div>
        <span className="tiny-note">
          {filteredFindings.length} of {findings.length} items
        </span>
      </div>
      {availableStates.length > 1 && (
        <div className="filter-bar" role="group" aria-label="Filter findings">
          <button
            type="button"
            className={`feedback-chip${findingFilter === 'all' ? ' active' : ''}`}
            onClick={() => onFilterChange('all')}
          >
            All ({findings.length})
          </button>
          {availableStates.map((state) => {
            const count = findings.filter((item) => item.state === state).length;
            return (
              <button
                key={state}
                type="button"
                className={`feedback-chip${findingFilter === state ? ' active' : ''}`}
                onClick={() => onFilterChange(state)}
              >
                {stateLabel(state)} ({count})
              </button>
            );
          })}
        </div>
      )}
      <div className="finding-list">
        {filteredFindings.map((item) => (
          <FindingCard
            key={item.id}
            finding={item}
            sourceLabel={item.source_id ? sourceLabelsById[item.source_id] : undefined}
            onEvidence={onEvidence}
          />
        ))}
      </div>
    </section>
  );
}

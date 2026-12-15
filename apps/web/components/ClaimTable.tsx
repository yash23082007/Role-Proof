"use client";

import { useEffect, useState } from "react";
import type { Claim, Source } from "../lib/schemas";

type RowState = "idle" | "saving" | "saved" | "error";

export default function ClaimTable({
  claims,
  sources = [],
  onSave,
  onInspectSource,
}: {
  claims: Claim[];
  sources?: Source[];
  onSave: (label: string, value: string) => Promise<void>;
  onInspectSource?: (sourceId: string, highlight?: string) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, RowState>>({});

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const claim of claims) nextDrafts[claim.label] = claim.value;
    setDrafts(nextDrafts);
  }, [claims]);

  async function save(label: string, value: string) {
    setStates((current) => ({ ...current, [label]: "saving" }));
    try {
      await onSave(label, value);
      setStates((current) => ({ ...current, [label]: "saved" }));
    } catch {
      setStates((current) => ({ ...current, [label]: "error" }));
    }
  }

  function statusLabel(state: RowState | undefined) {
    if (state === "saving") return "Saving…";
    if (state === "saved") return "Saved";
    if (state === "error") return "Save failed";
    return "↳ editable";
  }

  return (
    <section className="panel claims-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">EXTRACTED CLAIMS</span>
          <h2>Details from the material</h2>
        </div>
        <span className="tiny-note">Editable · saves on blur</span>
      </div>
      <div className="claim-list">
        {claims.map((claim) => {
          const draft = drafts[claim.label] ?? claim.value;
          const rowState = states[claim.label];
          const wasEdited = Boolean(
            claim.original_value && claim.original_value !== claim.value,
          );
          const matchedSource = sources.find((s) => s.id === claim.artifact_id);
          const sourceLabel =
            matchedSource?.filename || matchedSource?.url || "Supplied text";
          const canTrace =
            Boolean(matchedSource && onInspectSource) &&
            claim.value !== "Not found in supplied text";
          return (
            <div className="claim-row" key={claim.label}>
              <div className="claim-label-col">
                <label htmlFor={`claim-${claim.label}`}>{claim.label}</label>
                {canTrace && (
                  <button
                    type="button"
                    className="claim-source-link"
                    onClick={() =>
                      onInspectSource?.(claim.artifact_id, claim.value)
                    }
                  >
                    From: {sourceLabel} ↗
                  </button>
                )}
              </div>
              <div className="claim-input-wrap">
                <input
                  id={`claim-${claim.label}`}
                  aria-label={`Edit ${claim.label}`}
                  value={draft}
                  onChange={(event) => {
                    const nextValue = event.currentTarget.value;
                    setDrafts((current) => ({
                      ...current,
                      [claim.label]: nextValue,
                    }));
                    setStates((current) => ({
                      ...current,
                      [claim.label]: "idle",
                    }));
                  }}
                  onBlur={() => {
                    const trimmed = draft.trim();
                    if (!trimmed) {
                      setDrafts((current) => ({
                        ...current,
                        [claim.label]: claim.value,
                      }));
                      return;
                    }
                    if (trimmed !== claim.value) {
                      void save(claim.label, trimmed);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                {wasEdited && (
                  <span className="claim-original">
                    Original extracted: {claim.original_value}
                  </span>
                )}
              </div>
              <small
                className={
                  rowState === "error"
                    ? "claim-error"
                    : rowState === "saved"
                      ? "claim-saved"
                      : undefined
                }
              >
                {statusLabel(rowState)}
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

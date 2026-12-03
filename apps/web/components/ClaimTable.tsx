"use client";

import { useState } from "react";
import type { Claim } from "../lib/schemas";

export default function ClaimTable({
  claims,
  onSave,
}: {
  claims: Claim[];
  onSave: (label: string, value: string) => Promise<void>;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  async function save(label: string, value: string) {
    setSaving(label);
    try {
      await onSave(label, value);
    } finally {
      setSaving(null);
    }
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
        {claims.map((claim) => (
          <label className="claim-row" key={claim.label}>
            <span>{claim.label}</span>
            <input
              aria-label={`Edit ${claim.label}`}
              defaultValue={claim.value}
              onBlur={(event) => {
                if (
                  event.currentTarget.value.trim() &&
                  event.currentTarget.value !== claim.value
                )
                  void save(claim.label, event.currentTarget.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            <small>{saving === claim.label ? "Saving…" : "↳ editable"}</small>
          </label>
        ))}
      </div>
    </section>
  );
}

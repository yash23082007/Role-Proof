from datetime import datetime, timezone
from typing import Any


def build_report(run_id: str, claims: list[dict[str, Any]], sources: list[dict[str, Any]], findings: list[dict[str, Any]]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": run_id, "created_at": now, "updated_at": now, "status": "completed", "stage": "complete",
        "scope": "Bounded public retrieval and deterministic rules; ownership is not authenticated.",
        "limitations": ["No fraud verdict or probability score.", "Only supplied materials and URLs were reviewed.", "Missing evidence remains unresolved."],
        "claims": claims, "sources": sources, "findings": findings, "methodology_version": "0.1.0",
    }

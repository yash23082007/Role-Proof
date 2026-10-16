from typing import Any


def build_evidence_graph(claims: list[dict[str, Any]], sources: list[dict[str, Any]], findings: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    """Expose the claim → source → finding links already persisted in each report."""
    source_ids = {source.get("id") for source in sources}
    return {
        "claims": claims,
        "sources": sources,
        "findings": [{**finding, "source_known": finding.get("source_id") in source_ids if finding.get("source_id") else False} for finding in findings],
    }

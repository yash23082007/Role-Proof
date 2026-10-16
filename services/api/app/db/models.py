from dataclasses import dataclass


@dataclass(frozen=True)
class AnalysisRun:
    id: str
    created_at: str
    updated_at: str
    status: str
    stage: str
    source_count: int
    text_chars: int
    error: str | None = None


@dataclass(frozen=True)
class ClaimRecord:
    run_id: str
    label: str
    value: str
    artifact_id: str

from enum import StrEnum


class AnalysisStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class FindingState(StrEnum):
    ATTENTION = "attention"
    CONFLICT = "conflict"
    CONSISTENT = "consistent"
    OPEN = "open"

from pydantic import BaseModel


class Finding(BaseModel):
    id: str
    rule_id: str
    severity: str
    state: str
    title: str
    explanation: str
    evidence: str
    source_id: str | None = None

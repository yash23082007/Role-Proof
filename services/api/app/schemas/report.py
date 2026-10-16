from pydantic import BaseModel

from .claim import Claim
from .finding import Finding


class Report(BaseModel):
    id: str
    created_at: str
    updated_at: str
    status: str
    stage: str
    claims: list[Claim]
    findings: list[Finding]
    sources: list[dict]
    limitations: list[str]
    methodology_version: str

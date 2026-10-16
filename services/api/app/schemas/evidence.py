from pydantic import BaseModel


class Evidence(BaseModel):
    id: str
    source_id: str | None = None
    excerpt: str
    observed_at: str | None = None

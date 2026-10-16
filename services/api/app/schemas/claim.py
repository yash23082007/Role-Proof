from pydantic import BaseModel, Field


class Claim(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    value: str = Field(max_length=1000)
    artifact_id: str

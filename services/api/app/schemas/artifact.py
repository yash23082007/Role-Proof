from pydantic import BaseModel, Field


class ArtifactInput(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(max_length=120)
    size_bytes: int = Field(ge=0, le=5 * 1024 * 1024)

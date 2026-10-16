from pydantic import BaseModel, Field, field_validator
from ..config import MAX_TEXT
from ..core.security import validate_url


class CheckRequest(BaseModel):
    text: str = Field(default="", max_length=MAX_TEXT)
    listing_url: str | None = Field(default=None, max_length=2048)
    source_urls: list[str] = Field(default_factory=list, max_length=3)

    @field_validator("listing_url")
    @classmethod
    def valid_listing(cls, value: str | None) -> str | None:
        if value:
            validate_url(value)
        return value

    @field_validator("source_urls")
    @classmethod
    def valid_sources(cls, values: list[str]) -> list[str]:
        for value in values:
            validate_url(value)
        return values


class ClaimUpdate(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    value: str = Field(min_length=1, max_length=500)

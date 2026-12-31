from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from ..config import MAX_TEXT
from ..core.security import validate_url


class CheckRequest(BaseModel):
    text: str = Field(default="", max_length=MAX_TEXT)
    recruiter_message: str = Field(default="", max_length=MAX_TEXT)
    offer_details: str = Field(default="", max_length=MAX_TEXT)
    retrieve_urls: bool = True
    listing_url: str | None = Field(default=None, max_length=2048)
    source_urls: list[str] = Field(default_factory=list, max_length=3)

    @model_validator(mode="after")
    def limit_combined_text(self):
        if len(self.text) + len(self.recruiter_message) + len(self.offer_details) > MAX_TEXT:
            raise ValueError("Use at most 30,000 characters across all text fields")
        return self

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


class ClaimValue(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    value: str = Field(min_length=1, max_length=500)


class ClaimUpdate(ClaimValue):
    label: str = Field(min_length=1, max_length=80)

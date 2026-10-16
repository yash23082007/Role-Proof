from dataclasses import dataclass

from ..core.limits import MAX_NETWORK_REQUESTS, MAX_URLS


@dataclass(frozen=True)
class AnalysisPlan:
    urls: tuple[str, ...]
    request_budget: int = MAX_NETWORK_REQUESTS


def plan_analysis(listing_url: str | None, source_urls: list[str]) -> AnalysisPlan:
    urls = ([listing_url] if listing_url else []) + source_urls[:MAX_URLS - int(bool(listing_url))]
    return AnalysisPlan(tuple(urls[:MAX_URLS]))

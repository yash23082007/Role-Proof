from typing import Any

from .safe_fetch import fetch_public


def retrieve_source(url: str, deadline: float, budget: dict[str, int]) -> dict[str, Any]:
    final_url, text = fetch_public(url, deadline, budget)
    return {"url": final_url, "text": text, "trusted": False}

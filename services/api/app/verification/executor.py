import time
from typing import Any

from .planner import AnalysisPlan
from .tools import retrieve_source


def execute_plan(plan: AnalysisPlan, deadline_seconds: int = 25) -> list[dict[str, Any]]:
    deadline = time.monotonic() + deadline_seconds
    budget = {"remaining": plan.request_budget}
    results = []
    for url in plan.urls:
        try:
            results.append({"status": "retrieved", **retrieve_source(url, deadline, budget)})
        except Exception as exc:
            results.append({"status": "failed", "url": url, "detail": str(exc)[:180]})
    return results

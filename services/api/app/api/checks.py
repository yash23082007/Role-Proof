import re

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel, Field

from ..schemas.check import CheckRequest, ClaimUpdate

router = APIRouter(prefix="/api/v1/checks", tags=["checks"])


class ClaimValue(BaseModel):
    value: str = Field(min_length=1, max_length=500)


def _api():
    # Lazy import keeps route modules separate without a main-module import cycle.
    from .. import main
    return main


@router.post("", status_code=202)
def create_check_v1(payload: CheckRequest, background_tasks: BackgroundTasks):
    api = _api()
    run = api.start_check(payload)
    background_tasks.add_task(api.execute_check, payload, run["id"])
    return run


@router.get("")
def list_checks_v1():
    return _api().list_checks()


@router.get("/{run_id}")
def read_check_v1(run_id: str):
    return _api().read_check(run_id)


@router.post("/{run_id}/analyze", status_code=202)
def analyze_check_v1(run_id: str, payload: CheckRequest, background_tasks: BackgroundTasks):
    api = _api()
    api.get_run(run_id)
    run = api.start_check(payload)
    background_tasks.add_task(api.execute_check, payload, run["id"])
    return run


@router.patch("/{run_id}/claims/{claim_id}")
def edit_claim_v1(run_id: str, claim_id: str, payload: ClaimValue):
    report = _api().get_run(run_id)
    claim = next((item for item in report["claims"] if re.sub(r"[^a-z0-9]+", "-", item["label"].casefold()).strip("-") == claim_id), None)
    if claim is None:
        from fastapi import HTTPException
        raise HTTPException(404, "Claim not found")
    return _api().edit_claim(run_id, ClaimUpdate(label=claim["label"], value=payload.value))


@router.delete("/{run_id}", status_code=204)
def delete_check_v1(run_id: str):
    return _api().delete_check(run_id)

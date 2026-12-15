import re

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field

from ..config import MAX_TEXT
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
    run = api.create_check(payload, initialize_only=True)
    background_tasks.add_task(api.execute_check, payload, run["id"])
    return run


@router.post("/upload", status_code=202)
async def create_check_upload_v1(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(default=[]),
    text: str = Form(default=""),
    listing_url: str = Form(default=""),
    source_urls: str = Form(default=""),
):
    api = _api()
    file_artifacts = await api.prepare_upload_artifacts(files)
    sources = [item.strip() for item in re.split(r"[\n,]+", source_urls) if item.strip()]
    try:
        payload = CheckRequest(text=text[:MAX_TEXT], listing_url=listing_url.strip() or None, source_urls=sources[:3])
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    run = api.create_check(payload, supplied_artifacts=file_artifacts, initialize_only=True)
    background_tasks.add_task(api.execute_check, payload, run["id"], file_artifacts)
    return run


@router.get("")
def list_checks_v1(
    response: Response,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str = Query(default="", max_length=120),
):
    items, total = _api().list_checks_page(limit=limit, offset=offset, q=q)
    response.headers["X-Total-Count"] = str(total)
    return items


@router.get("/{run_id}")
def read_check_v1(run_id: str):
    return _api().read_check(run_id)


@router.post("/{run_id}/analyze", status_code=202)
def analyze_check_v1(run_id: str, payload: CheckRequest, background_tasks: BackgroundTasks):
    api = _api()
    run = api.create_check(payload, run_id=run_id, initialize_only=True)
    background_tasks.add_task(api.execute_check, payload, run["id"])
    return run


@router.patch("/{run_id}/claims/{claim_id}")
def edit_claim_v1(run_id: str, claim_id: str, payload: ClaimValue):
    report = _api().get_run(run_id)
    claim = next((item for item in report["claims"] if re.sub(r"[^a-z0-9]+", "-", item["label"].casefold()).strip("-") == claim_id), None)
    if claim is None:
        raise HTTPException(404, "Claim not found")
    return _api().edit_claim(run_id, ClaimUpdate(label=claim["label"], value=payload.value))


@router.delete("/{run_id}", status_code=204)
def delete_check_v1(run_id: str):
    return _api().delete_check(run_id)

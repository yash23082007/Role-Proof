import re
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import ValidationError

from ..schemas.check import CheckRequest, ClaimUpdate, ClaimValue

router = APIRouter(prefix="/api/v1/checks", tags=["checks"])


def _api():
    # Lazy import keeps route modules separate without a main-module import cycle.
    from .. import main
    return main


@router.post("", status_code=202)
def create_check_v1(payload: CheckRequest, background_tasks: BackgroundTasks):
    api = _api()
    owner_id = api.owner.get()
    run = api.create_check(payload, initialize_only=True, owner_id=owner_id)
    background_tasks.add_task(api.execute_check, payload, run["id"], owner_id=owner_id)
    return run


@router.post("/upload", status_code=202)
async def create_check_upload_v1(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(default=[]),
    text: str = Form(default=""),
    recruiter_message: str = Form(""),
    offer_details: str = Form(""),
    retrieve_urls: bool = Form(True),
    listing_url: str = Form(""),
    source_urls: str = Form(default=""),
):
    api = _api()
    file_artifacts = await api.prepare_upload_artifacts(files)
    sources = [item.strip() for item in source_urls.splitlines() if item.strip()]
    try:
        payload = CheckRequest(
            text=text, recruiter_message=recruiter_message, offer_details=offer_details,
            retrieve_urls=retrieve_urls, listing_url=listing_url.strip() or None, source_urls=sources,
        )
    except ValidationError as exc:
        raise HTTPException(422, exc.errors()[0]["msg"]) from None
    owner_id = api.owner.get()
    run = api.create_check(payload, supplied_artifacts=file_artifacts, initialize_only=True, owner_id=owner_id)
    background_tasks.add_task(api.execute_check, payload, run["id"], file_artifacts, owner_id=owner_id)
    return run


@router.get("")
def list_checks_v1(
    response: Response,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str = Query(default="", max_length=120),
    sort: Literal["oldest", "newest"] = "newest",
):
    items, total = _api().list_checks_page(limit=limit, offset=offset, q=q, oldest=sort == "oldest")
    response.headers["X-Total-Count"] = str(total)
    return items


@router.get("/{run_id}")
def read_check_v1(run_id: str):
    return _api().read_check(run_id)


@router.post("/{run_id}/analyze", status_code=202)
def analyze_check_v1(run_id: str, payload: CheckRequest, background_tasks: BackgroundTasks):
    api = _api()
    owner_id = api.owner.get()
    run = api.create_check(payload, run_id=run_id, initialize_only=True, owner_id=owner_id)
    background_tasks.add_task(api.execute_check, payload, run["id"], owner_id=owner_id)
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

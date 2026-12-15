"""RoleProof local API: bounded extraction and evidence-first rules."""
from __future__ import annotations

import contextlib
import csv
import datetime as dt
import json
import os
import re
import threading
import time
import uuid
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from .config import DB_PATH, MAX_ANALYSIS_SECONDS, MAX_NETWORK_REQUESTS, MAX_TEXT, MAX_UPLOAD_REQUEST_BYTES, MAX_URLS, URL_FETCH_ENABLED
from .core.security import fetch_public, report_url
from .db.session import db_session, init_db as _db_init_db
from .ingestion.normalize_text import extract_claims
from .ingestion.validate_file import read_upload
from .schemas.check import CheckRequest, ClaimUpdate
from .verification.rules import build_findings, compare_source_claims, source_comparison_inputs

DB_PATH.parent.mkdir(parents=True, exist_ok=True)


@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="RoleProof", version="0.1.0", description="Evidence-first opportunity review API", lifespan=lifespan)
allowed_origins = [x.strip() for x in os.getenv("ROLEPROOF_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000,http://127.0.0.1:8000").split(",") if x.strip()]
allowed_hosts = [x.strip() for x in os.getenv("ROLEPROOF_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1],api").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Content-Type"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)
rate_lock = threading.Lock()
rate_buckets: dict[str, list[float]] = {}


def _is_upload_path(path: str) -> bool:
    if path in {"/api/checks/upload", "/api/checks/files", "/api/v1/checks/upload"}:
        return True
    return path.startswith("/api/v1/checks/") and path.endswith("/artifacts")


def _request_body_limit(path: str) -> int:
    return MAX_UPLOAD_REQUEST_BYTES if _is_upload_path(path) else 150 * 1024


@app.middleware("http")
async def check_browser_origin(request, call_next):
    origin = request.headers.get("origin")
    if request.method in {"POST", "PATCH", "DELETE"} and origin and origin not in allowed_origins:
        return Response(json.dumps({"detail": "Origin is not allowed"}), status_code=403, media_type="application/json")
    if request.method in {"POST", "PATCH"} and request.url.path.startswith("/api/"):
        limit = _request_body_limit(request.url.path)
        raw_len = request.headers.get("content-length")
        if raw_len is not None:
            try:
                content_length = int(raw_len)
            except ValueError:
                return Response(json.dumps({"detail": "Invalid content length"}), status_code=400, media_type="application/json")
            if content_length > limit:
                return Response(json.dumps({"detail": f"Request exceeds the {limit // 1024} KB limit"}), status_code=413, media_type="application/json")
        else:
            chunks: list[bytes] = []
            total = 0
            async for chunk in request.stream():
                total += len(chunk)
                if total > limit:
                    return Response(json.dumps({"detail": f"Request exceeds the {limit // 1024} KB limit"}), status_code=413, media_type="application/json")
                chunks.append(chunk)
            request._body = b"".join(chunks)
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        with rate_lock:
            stale_ips = [ip for ip, stamps in rate_buckets.items() if not any(now - s < 60 for s in stamps)]
            for ip in stale_ips:
                del rate_buckets[ip]
            recent = [stamp for stamp in rate_buckets.get(client_ip, []) if now - stamp < 60]
            if len(recent) >= 30:
                return Response(json.dumps({"detail": "Local analysis rate limit reached; try again in a minute."}), status_code=429, media_type="application/json", headers={"Retry-After": "60"})
            recent.append(now)
            rate_buckets[client_ip] = recent
    return await call_next(request)


def connect():
    return db_session(DB_PATH)


def init_db() -> None:
    _db_init_db(DB_PATH)


def get_run(run_id: str) -> dict[str, Any]:
    with connect() as db:
        row = db.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Analysis run not found")
        report = json.loads(row["report_json"])
        report.update({"status": row["status"], "stage": row["stage"], "error": row["error"], "source_count": row["source_count"]})
        report["claims"] = [
            dict(c)
            for c in db.execute(
                "SELECT label,value,artifact_id,original_value,edited_at FROM claims WHERE run_id=? ORDER BY rowid",
                (run_id,),
            )
        ]
        report["sources"] = [
            dict(s)
            for s in db.execute(
                "SELECT id,url,kind,status,retrieved_at,excerpt,detail,filename,char_count FROM sources WHERE run_id=? ORDER BY rowid",
                (run_id,),
            )
        ]
        report["findings"] = [
            dict(f)
            for f in db.execute(
                "SELECT id,rule_id,severity,state,title,explanation,evidence,source_id FROM findings WHERE run_id=? ORDER BY rowid",
                (run_id,),
            )
        ]
        return report


DEFAULT_LIMITATIONS = [
    "No fraud verdict or probability score.",
    "Only supplied text and listed URLs were checked.",
    "A missing page or missing match is unresolved, not proof of wrongdoing.",
    "Public pages can be incomplete or misleading.",
    "Confirm important facts through an independently found official channel.",
]


def record_stage(run_id: str, stage: str, status: str = "running", error: str | None = None) -> None:
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    with connect() as db:
        db.execute("UPDATE runs SET updated_at=?,status=?,stage=?,error=? WHERE id=?", (now, status, stage, error, run_id))
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, now, status, stage))


async def prepare_upload_artifacts(files: list[UploadFile]) -> list[dict[str, Any]]:
    if len(files) > 3:
        raise HTTPException(413, "Maximum 3 files per analysis")
    artifacts: list[dict[str, Any]] = []
    for file in files:
        extracted, description = await read_upload(file)
        filename = file.filename or "upload"
        artifacts.append({
            "id": str(uuid.uuid4()),
            "text": extracted[:MAX_TEXT],
            "kind": "uploaded_file",
            "url": None,
            "filename": filename,
            "char_count": len(extracted),
            "excerpt": extracted[:500],
            "detail": f"{filename}: {description} ({len(extracted)} characters). Original file bytes are not retained.",
        })
    return artifacts


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mode": "local evidence review", "version": app.version}


def create_check(
    payload: CheckRequest,
    run_id: str | None = None,
    supplied_artifacts: list[dict[str, Any]] | None = None,
    initialize_only: bool = False,
) -> dict[str, Any]:
    supplied_list = supplied_artifacts or []
    if not payload.text.strip() and not payload.listing_url and not payload.source_urls and not supplied_list:
        raise HTTPException(422, "Provide text, a supported file, or at least one source URL")
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    urls = ([payload.listing_url] if payload.listing_url else []) + payload.source_urls
    initial_source_count = (1 if payload.text.strip() else 0) + len(supplied_list) + len(urls[:MAX_URLS])
    text_len = len(payload.text) + sum(item["char_count"] for item in supplied_list)
    if initialize_only:
        if run_id is None:
            run_id = "RP-" + uuid.uuid4().hex[:10].upper()
            created_at = now
            existing = False
        else:
            created_at = get_run(run_id)["created_at"]
            existing = True
        queued = {
            "id": run_id,
            "created_at": created_at,
            "updated_at": now,
            "status": "running",
            "stage": "queued",
            "scope": "Bounded public page retrieval and deterministic local rules. Source ownership and employer identity are not authenticated.",
            "limitations": DEFAULT_LIMITATIONS,
            "claims": [],
            "findings": [],
            "sources": [],
            "methodology_version": "0.1.0",
            "source_count": initial_source_count,
        }
        metadata = json.dumps({k: v for k, v in queued.items() if k not in {"claims", "sources", "findings"}})
        with connect() as db:
            if existing:
                db.execute(
                    "UPDATE runs SET updated_at=?,status='running',stage='queued',source_count=?,text_chars=?,report_json=?,error=NULL WHERE id=?",
                    (now, initial_source_count, text_len, metadata, run_id),
                )
            else:
                db.execute(
                    "INSERT INTO runs(id,created_at,updated_at,status,stage,source_count,text_chars,report_json) VALUES(?,?,?,?,?,?,?,?)",
                    (run_id, created_at, now, "running", "queued", initial_source_count, text_len, metadata),
                )
            db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, now, "running", "queued"))
        return queued

    run_id = run_id or "RP-" + uuid.uuid4().hex[:10].upper()
    created_at = now
    artifacts: list[dict[str, str]] = []
    sources: list[dict[str, Any]] = []
    status, stage = "running", "source_retrieval"
    with connect() as db:
        existing_row = db.execute("SELECT created_at FROM runs WHERE id=?", (run_id,)).fetchone()
        if existing_row:
            created_at = existing_row["created_at"]
            db.execute(
                "UPDATE runs SET updated_at=?,status=?,stage=?,source_count=?,text_chars=?,error=NULL WHERE id=?",
                (now, status, stage, (1 if payload.text.strip() else 0) + len(supplied_list) + len(urls[:MAX_URLS]), len(payload.text), run_id),
            )
        else:
            db.execute(
                "INSERT INTO runs(id,created_at,updated_at,status,stage,source_count,text_chars,report_json) VALUES(?,?,?,?,?,?,?,?)",
                (run_id, created_at, now, status, stage, len(urls), len(payload.text), "{}"),
            )
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, now, status, stage))
    if payload.text.strip():
        text_body = payload.text.strip()
        text_id = str(uuid.uuid4())
        artifacts.append({"text": text_body, "id": text_id, "label": "Supplied text"})
        sources.append({
            "id": text_id,
            "url": None,
            "kind": "user_supplied",
            "status": "supplied",
            "retrieved_at": now,
            "excerpt": text_body[:500],
            "detail": f"Excerpt from supplied text ({len(text_body)} characters); original body is not retained.",
            "filename": None,
            "char_count": len(text_body),
        })
    for item in supplied_list:
        artifacts.append({"text": item["text"], "id": item["id"], "label": item["filename"]})
        sources.append({
            "id": item["id"],
            "url": None,
            "kind": item["kind"],
            "status": "supplied",
            "retrieved_at": now,
            "excerpt": item["excerpt"],
            "detail": item["detail"],
            "filename": item["filename"],
            "char_count": item["char_count"],
        })
    network_deadline = time.monotonic() + MAX_ANALYSIS_SECONDS
    request_budget = {"remaining": MAX_NETWORK_REQUESTS}
    record_stage(run_id, "retrieving_sources")
    for index, url in enumerate(urls[:MAX_URLS]):
        source_id = str(uuid.uuid4())
        try:
            if not URL_FETCH_ENABLED:
                raise ValueError("Public URL retrieval is disabled by URL_FETCH_ENABLED=false. Supplied text can still be reviewed.")
            final_url, page_text = fetch_public(url, network_deadline, request_budget)
            safe_final = report_url(final_url)
            source = {
                "id": source_id,
                "url": safe_final,
                "kind": "listing" if index == 0 and payload.listing_url else "user_supplied",
                "status": "retrieved",
                "retrieved_at": dt.datetime.now(dt.timezone.utc).isoformat(),
                "excerpt": page_text[:500],
                "detail": f"Retrieved {len(page_text)} characters; page content is untrusted.",
                "filename": None,
                "char_count": len(page_text),
            }
            artifacts.append({"text": page_text[:MAX_TEXT], "id": source_id, "label": safe_final or "Retrieved page"})
        except Exception as exc:
            detail = str(exc)[:180] if isinstance(exc, ValueError) else f"Source check failed ({exc.__class__.__name__}); no source text was used."
            source = {
                "id": source_id,
                "url": report_url(url),
                "kind": "listing" if index == 0 and payload.listing_url else "user_supplied",
                "status": "failed",
                "retrieved_at": dt.datetime.now(dt.timezone.utc).isoformat(),
                "excerpt": "",
                "detail": detail,
                "filename": None,
                "char_count": 0,
            }
        sources.append(source)
    record_stage(run_id, "extracting_claims")
    claims: list[dict[str, str]] = []
    if artifacts:
        base_share = max(1, MAX_TEXT // len(artifacts))
        extra_budget = MAX_TEXT - base_share * len(artifacts)
        remaining = MAX_TEXT
        for index, artifact in enumerate(artifacts):
            if remaining <= 0:
                break
            slice_limit = min(remaining, base_share + (extra_budget if index == 0 else 0))
            excerpt = artifact["text"][:slice_limit]
            # Carry unused budget forward so shorter first artifacts don't waste capacity.
            if len(excerpt) < slice_limit and index + 1 < len(artifacts):
                base_share += (slice_limit - len(excerpt)) // (len(artifacts) - index - 1)
            remaining -= len(excerpt)
            if not excerpt:
                continue
            extracted = extract_claims(excerpt, artifact["id"])
            for claim in extracted:
                existing = next((x for x in claims if x["label"] == claim["label"] and x["value"] == "Not found in supplied text"), None)
                if existing:
                    existing.update(claim)
                elif not any(x["label"] == claim["label"] for x in claims):
                    claims.append(claim)
    record_stage(run_id, "evaluating_rules")
    primary_text = "\n".join(a["text"] for a in artifacts)[:MAX_TEXT]
    findings = build_findings(claims, [s["id"] for s in sources])
    findings.extend(compare_source_claims(artifacts))
    record_stage(run_id, "persisting_report")
    completed_at = dt.datetime.now(dt.timezone.utc).isoformat()
    report = {
        "id": run_id,
        "created_at": created_at,
        "updated_at": completed_at,
        "status": "completed",
        "stage": "complete",
        "scope": "Bounded public page retrieval and deterministic local rules. Source ownership and employer identity are not authenticated.",
        "limitations": DEFAULT_LIMITATIONS,
        "claims": claims,
        "findings": findings,
        "sources": sources,
        "methodology_version": "0.1.0",
        "source_count": len(sources),
    }
    with connect() as db:
        db.execute("DELETE FROM claims WHERE run_id=?", (run_id,))
        db.execute("DELETE FROM sources WHERE run_id=?", (run_id,))
        db.execute("DELETE FROM findings WHERE run_id=?", (run_id,))
        db.execute(
            "UPDATE runs SET updated_at=?,status='completed',stage='complete',source_count=?,text_chars=? WHERE id=?",
            (completed_at, len(sources), len(primary_text), run_id),
        )
        db.executemany(
            "INSERT INTO claims(run_id,label,value,artifact_id,original_value,edited_at) VALUES(?,?,?,?,?,NULL)",
            [(run_id, c["label"], c["value"], c["artifact_id"], c["value"]) for c in claims],
        )
        db.executemany(
            "INSERT INTO sources(id,run_id,url,kind,status,retrieved_at,excerpt,detail,filename,char_count) VALUES(?,?,?,?,?,?,?,?,?,?)",
            [(s["id"], run_id, s["url"], s["kind"], s["status"], s["retrieved_at"], s["excerpt"], s["detail"], s["filename"], s["char_count"]) for s in sources],
        )
        db.executemany(
            "INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)",
            [(f["id"], run_id, f["rule_id"], f["severity"], f["state"], f["title"], f["explanation"], f["evidence"], f.get("source_id")) for f in findings],
        )
        db.execute(
            "UPDATE runs SET report_json=? WHERE id=?",
            (json.dumps({k: v for k, v in report.items() if k not in {"claims", "sources", "findings"}}), run_id),
        )
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, completed_at, "completed", "complete"))
    return get_run(run_id)


@app.post("/api/checks", status_code=201)
def create_check_legacy(payload: CheckRequest) -> dict[str, Any]:
    return create_check(payload)


def execute_check(
    payload: CheckRequest,
    run_id: str,
    supplied_artifacts: list[dict[str, Any]] | None = None,
) -> None:
    try:
        create_check(payload, run_id=run_id, supplied_artifacts=supplied_artifacts)
    except Exception as exc:
        record_stage(run_id, "failed", status="failed", error=f"Analysis failed ({exc.__class__.__name__}). Resubmit the supplied input to retry.")


@app.post("/api/checks/upload", status_code=201)
async def create_check_with_artifacts(
    files: list[UploadFile] = File(default=[]),
    text: str = Form(default=""),
    listing_url: str = Form(default=""),
    source_urls: str = Form(default=""),
) -> dict[str, Any]:
    file_artifacts = await prepare_upload_artifacts(files)
    sources = [item.strip() for item in re.split(r"[\n,]+", source_urls) if item.strip()]
    try:
        payload = CheckRequest(text=text[:MAX_TEXT], listing_url=listing_url.strip() or None, source_urls=sources[:3])
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return await run_in_threadpool(create_check, payload, None, file_artifacts)


@app.get("/api/checks/{run_id}")
def read_check(run_id: str) -> dict[str, Any]:
    return get_run(run_id)


def list_checks_page(limit: int = 20, offset: int = 0, q: str = "") -> tuple[list[dict[str, Any]], int]:
    term = q.strip()
    where_sql = ""
    params: list[Any] = []
    if term:
        like = f"%{term}%"
        where_sql = (
            " WHERE id LIKE ? "
            "OR EXISTS (SELECT 1 FROM claims c WHERE c.run_id=runs.id AND c.value LIKE ?) "
            "OR EXISTS (SELECT 1 FROM sources s WHERE s.run_id=runs.id AND (s.url LIKE ? OR s.filename LIKE ?))"
        )
        params.extend([like, like, like, like])
    with connect() as db:
        total = db.execute(f"SELECT COUNT(*) FROM runs{where_sql}", params).fetchone()[0]
        rows = db.execute(
            f"SELECT id,created_at,updated_at,status,stage,source_count,error FROM runs{where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()
    return [dict(row) for row in rows], int(total)


@app.get("/api/checks")
def list_checks(
    response: Response,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str = Query(default="", max_length=120),
) -> list[dict[str, Any]]:
    items, total = list_checks_page(limit=limit, offset=offset, q=q)
    response.headers["X-Total-Count"] = str(total)
    return items


@app.patch("/api/checks/{run_id}/claims")
def edit_claim(run_id: str, payload: ClaimUpdate) -> dict[str, Any]:
    label = payload.label
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    with connect() as db:
        exists = db.execute("SELECT 1 FROM claims WHERE run_id=? AND label=?", (run_id, label)).fetchone()
        if not exists:
            raise HTTPException(404, "Claim not found")
        db.execute("UPDATE claims SET value=?, edited_at=? WHERE run_id=? AND label=?", (payload.value, now, run_id, label))
        claims = [dict(r) for r in db.execute("SELECT label,value,artifact_id FROM claims WHERE run_id=? ORDER BY rowid", (run_id,))]
        source_rows = [dict(r) for r in db.execute("SELECT id,url,filename,excerpt FROM sources WHERE run_id=? ORDER BY rowid", (run_id,))]
        db.execute("DELETE FROM findings WHERE run_id=?", (run_id,))
        findings = build_findings(claims, [item["id"] for item in source_rows])
        findings.extend(compare_source_claims(source_comparison_inputs(source_rows)))
        db.executemany(
            "INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)",
            [(f["id"], run_id, f["rule_id"], f["severity"], f["state"], f["title"], f["explanation"], f["evidence"], f.get("source_id")) for f in findings],
        )
    return get_run(run_id)


@app.delete("/api/checks/{run_id}", status_code=204)
def delete_check(run_id: str) -> Response:
    with connect() as db:
        cursor = db.execute("DELETE FROM runs WHERE id=?", (run_id,))
        if cursor.rowcount == 0:
            raise HTTPException(404, "Analysis run not found")
    return Response(status_code=204)


@app.get("/api/checks/{run_id}/export.csv")
def export_csv(run_id: str) -> Response:
    report = get_run(run_id)
    import io
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    def safe_cell(value: Any) -> str:
        text = str(value or "")
        if text.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")):
            return "'" + text
        return text

    writer.writerow(["Type", "Name", "Value or detail"])
    for claim in report["claims"]:
        writer.writerow([safe_cell("Claim"), safe_cell(claim["label"]), safe_cell(claim["value"])])
    for item in report["findings"]:
        writer.writerow([safe_cell("Finding"), safe_cell(item["title"]), safe_cell(f"{item['state']}: {item['explanation']} Evidence: {item['evidence']} Rule: {item['rule_id']}")])
    for source in report["sources"]:
        writer.writerow([safe_cell("Source"), safe_cell(source["filename"] or source["url"] or "Supplied text"), safe_cell(f"{source['status']}: {source['detail']}")])
    return Response(buffer.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="roleproof-{run_id}.json"'.replace(".json", ".csv")})


@app.get("/api/checks/{run_id}/export.json")
def export_json(run_id: str) -> Response:
    return Response(json.dumps(get_run(run_id), ensure_ascii=False, indent=2), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="roleproof-{run_id}.json"'})


from .api.health import router as health_router
from .api.artifacts import router as artifact_router
from .api.checks import router as checks_router
from .api.feedback import router as feedback_router
from .api.reports import router as reports_router
from .api.runs import router as runs_router

app.include_router(health_router)
app.include_router(checks_router)
app.include_router(artifact_router)
app.include_router(reports_router)
app.include_router(runs_router)
app.include_router(feedback_router)


@app.get("/api/{path:path}")
def unknown_api(path: str) -> Response:
    return Response(json.dumps({"detail": "Not found"}), status_code=404, media_type="application/json")

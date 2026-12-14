"""RoleProof local API: bounded extraction and evidence-first rules."""
from __future__ import annotations

import csv
import contextlib
import datetime as dt
import html.parser
import http.client
import ipaddress
import json
import os
import re
import socket
import sqlite3
import ssl
import threading
import time
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field, HttpUrl, field_validator
from .config import DB_PATH, MAX_ANALYSIS_SECONDS, MAX_FILE, MAX_NETWORK_REQUESTS, MAX_TEXT, MAX_URLS, ROOT, URL_FETCH_ENABLED
from .core import security
from .core.security import fetch_once, fetch_public, public_addresses, report_url, validate_url
from .ingestion.extract_html import TextExtractor
from .ingestion.extract_image import extract_image
from .ingestion.extract_pdf import extract_pdf
from .ingestion.normalize_text import extract_claims
from .ingestion.validate_file import read_upload
from .schemas.check import CheckRequest, ClaimUpdate
from .verification.rules import build_findings, compare_source_claims, finding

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


@app.middleware("http")
async def check_browser_origin(request, call_next):
    origin = request.headers.get("origin")
    if request.method in {"POST", "PATCH", "DELETE"} and origin and origin not in allowed_origins:
        return Response(json.dumps({"detail": "Origin is not allowed"}), status_code=403, media_type="application/json")
    if request.method in {"POST", "PATCH"} and request.url.path.startswith("/api/"):
        try:
            content_length = int(request.headers.get("content-length", "0"))
        except ValueError:
            return Response(json.dumps({"detail": "Invalid content length"}), status_code=400, media_type="application/json")
        limit = 16 * 1024 * 1024 if request.url.path == "/api/checks/upload" else 150 * 1024
        if content_length > limit:
            return Response(json.dumps({"detail": f"Request exceeds the {limit // 1024} KB limit"}), status_code=413, media_type="application/json")
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        with rate_lock:
            recent = [stamp for stamp in rate_buckets.get(client_ip, []) if now - stamp < 60]
            if len(recent) >= 30:
                return Response(json.dumps({"detail": "Local analysis rate limit reached; try again in a minute."}), status_code=429, media_type="application/json", headers={"Retry-After": "60"})
            recent.append(now)
            rate_buckets[client_ip] = recent
    return await call_next(request)


def connect() -> sqlite3.Connection:
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    return db


def init_db() -> None:
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS runs (
            id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
            status TEXT NOT NULL, stage TEXT NOT NULL, source_count INTEGER NOT NULL DEFAULT 0,
            text_chars INTEGER NOT NULL DEFAULT 0, report_json TEXT NOT NULL, error TEXT
        );
        CREATE TABLE IF NOT EXISTS claims (
            run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            label TEXT NOT NULL, value TEXT NOT NULL, artifact_id TEXT NOT NULL,
            PRIMARY KEY(run_id, label)
        );
        CREATE TABLE IF NOT EXISTS sources (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            url TEXT, kind TEXT NOT NULL, status TEXT NOT NULL, retrieved_at TEXT NOT NULL,
            excerpt TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS findings (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            rule_id TEXT NOT NULL, severity TEXT NOT NULL, state TEXT NOT NULL,
            title TEXT NOT NULL, explanation TEXT NOT NULL, evidence TEXT NOT NULL,
            source_id TEXT
        );
        CREATE TABLE IF NOT EXISTS feedback (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS run_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL, status TEXT NOT NULL, stage TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sources_run_id ON sources(run_id);
        CREATE INDEX IF NOT EXISTS idx_findings_run_id ON findings(run_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_run_id ON feedback(run_id);
        """)
        db.execute("UPDATE runs SET status='failed',stage='interrupted',updated_at=?,error='The local process stopped before this run finished. Resubmit the supplied input to retry.' WHERE status='running'", (dt.datetime.now(dt.timezone.utc).isoformat(),))




































def get_run(run_id: str) -> dict[str, Any]:
    with connect() as db:
        row = db.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Analysis run not found")
        report = json.loads(row["report_json"])
        report.update({"status": row["status"], "stage": row["stage"], "error": row["error"]})
        report["claims"] = [dict(c) for c in db.execute("SELECT label,value,artifact_id FROM claims WHERE run_id=? ORDER BY rowid", (run_id,))]
        report["sources"] = [dict(s) for s in db.execute("SELECT id,url,kind,status,retrieved_at,excerpt,detail FROM sources WHERE run_id=? ORDER BY rowid", (run_id,))]
        report["findings"] = [dict(f) for f in db.execute("SELECT id,rule_id,severity,state,title,explanation,evidence,source_id FROM findings WHERE run_id=? ORDER BY rowid", (run_id,))]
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


def start_check(payload: CheckRequest) -> dict[str, Any]:
    if not payload.text.strip() and not payload.listing_url and not payload.source_urls:
        raise HTTPException(422, "Provide text or at least one source URL")
    run_id = "RP-" + uuid.uuid4().hex[:10].upper()
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    urls = ([payload.listing_url] if payload.listing_url else []) + payload.source_urls
    report = {
        "id": run_id, "created_at": now, "updated_at": now, "status": "running", "stage": "queued",
        "scope": "Bounded public page retrieval and deterministic local rules. Source ownership and employer identity are not authenticated.",
        "limitations": DEFAULT_LIMITATIONS, "claims": [], "findings": [], "sources": [],
        "methodology_version": "0.1.0", "source_count": len(urls),
    }
    with connect() as db:
        db.execute("INSERT INTO runs(id,created_at,updated_at,status,stage,source_count,text_chars,report_json) VALUES(?,?,?,?,?,?,?,?)", (run_id, now, now, "running", "queued", len(urls), len(payload.text), json.dumps({k:v for k,v in report.items() if k not in {"claims","sources","findings"}})))
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, now, "running", "queued"))
    return report


def persist_report(report: dict[str, Any], status: str, stage: str, text_chars: int, error: str | None = None) -> None:
    with connect() as db:
        db.execute("UPDATE runs SET updated_at=?,status=?,stage=?,text_chars=?,report_json=?,error=? WHERE id=?", (dt.datetime.now(dt.timezone.utc).isoformat(), status, stage, text_chars, json.dumps({k:v for k,v in report.items() if k not in {"claims","sources","findings"}}), error, report["id"]))




@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mode": "local evidence review", "version": app.version}


@app.post("/api/checks", status_code=201)
def create_check(payload: CheckRequest, run_id: str | None = None) -> dict[str, Any]:
    if not payload.text.strip() and not payload.listing_url and not payload.source_urls:
        raise HTTPException(422, "Provide text or at least one source URL")
    run_id = run_id or "RP-" + uuid.uuid4().hex[:10].upper()
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    artifacts: list[dict[str, str]] = []
    sources: list[dict[str, Any]] = []
    urls = ([payload.listing_url] if payload.listing_url else []) + payload.source_urls
    status, stage = "running", "source_retrieval"
    with connect() as db:
        if db.execute("SELECT 1 FROM runs WHERE id=?", (run_id,)).fetchone():
            db.execute("UPDATE runs SET updated_at=?,status=?,stage=?,source_count=?,text_chars=?,error=NULL WHERE id=?", (now, status, stage, len(urls), len(payload.text), run_id))
        else:
            db.execute("INSERT INTO runs(id,created_at,updated_at,status,stage,source_count,text_chars,report_json) VALUES(?,?,?,?,?,?,?,?)", (run_id, now, now, status, stage, len(urls), len(payload.text), "{}"))
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, now, status, stage))
    combined_text = payload.text.strip()
    network_deadline = time.monotonic() + MAX_ANALYSIS_SECONDS
    request_budget = {"remaining": MAX_NETWORK_REQUESTS}
    record_stage(run_id, "retrieving_sources")
    for index, url in enumerate(urls[:MAX_URLS]):
        source_id = str(uuid.uuid4())
        try:
            if not URL_FETCH_ENABLED:
                raise ValueError("Public URL retrieval is disabled by URL_FETCH_ENABLED=false. Supplied text can still be reviewed.")
            final_url, page_text = fetch_public(url, network_deadline, request_budget)
            source = {"id": source_id, "url": report_url(final_url), "kind": "listing" if index == 0 and payload.listing_url else "user_supplied", "status": "retrieved", "retrieved_at": dt.datetime.now(dt.timezone.utc).isoformat(), "excerpt": page_text[:500], "detail": f"Retrieved {len(page_text)} characters; page content is untrusted."}
            combined_text += "\n\n" + page_text[:MAX_TEXT]
            artifacts.append({"text": page_text[:MAX_TEXT], "id": source_id})
        except Exception as exc:
            detail = str(exc)[:180] if isinstance(exc, ValueError) else f"Source check failed ({exc.__class__.__name__}); no source text was used."
            source = {"id": source_id, "url": report_url(url), "kind": "listing" if index == 0 and payload.listing_url else "user_supplied", "status": "failed", "retrieved_at": dt.datetime.now(dt.timezone.utc).isoformat(), "excerpt": "", "detail": detail}
        sources.append(source)
    if payload.text.strip():
        input_artifact = {"text": payload.text.strip(), "id": "artifact-user-text"}
        artifacts.insert(0, input_artifact)
        sources.insert(0, {"id": input_artifact["id"], "url": None, "kind": "user_supplied", "status": "supplied", "retrieved_at": now, "excerpt": input_artifact["text"][:500], "detail": "Excerpt from text supplied by the user; original body is not retained."})
    record_stage(run_id, "extracting_claims")
    claims: list[dict[str, str]] = []
    remaining = MAX_TEXT
    for artifact in artifacts:
        excerpt = artifact["text"][:remaining]
        remaining -= len(excerpt)
        if not excerpt:
            break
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
    report = {"id": run_id, "created_at": now, "updated_at": now, "status": "completed", "stage": "complete", "scope": "Bounded public page retrieval and deterministic local rules. Source ownership and employer identity are not authenticated.", "limitations": DEFAULT_LIMITATIONS, "claims": claims, "findings": findings, "sources": sources, "methodology_version": "0.1.0", "source_count": len(urls)}
    with connect() as db:
        db.execute("UPDATE runs SET updated_at=?,status='completed',stage='complete',text_chars=? WHERE id=?", (dt.datetime.now(dt.timezone.utc).isoformat(), len(primary_text), run_id))
        db.executemany("INSERT INTO claims(run_id,label,value,artifact_id) VALUES(?,?,?,?)", [(run_id,c["label"],c["value"],c["artifact_id"]) for c in claims])
        db.executemany("INSERT INTO sources(id,run_id,url,kind,status,retrieved_at,excerpt,detail) VALUES(?,?,?,?,?,?,?,?)", [(s["id"],run_id,s["url"],s["kind"],s["status"],s["retrieved_at"],s["excerpt"],s["detail"]) for s in sources])
        db.executemany("INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)", [(f["id"],run_id,f["rule_id"],f["severity"],f["state"],f["title"],f["explanation"],f["evidence"],f.get("source_id")) for f in findings])
        db.execute("UPDATE runs SET report_json=? WHERE id=?", (json.dumps({k:v for k,v in report.items() if k not in {"claims","sources","findings"}}), run_id))
        db.execute("INSERT INTO run_events(run_id,created_at,status,stage) VALUES(?,?,?,?)", (run_id, dt.datetime.now(dt.timezone.utc).isoformat(), "completed", "complete"))
    return get_run(run_id)


def execute_check(payload: CheckRequest, run_id: str) -> None:
    try:
        create_check(payload, run_id=run_id)
    except Exception as exc:
        record_stage(run_id, "failed", status="failed", error=f"Analysis failed ({exc.__class__.__name__}). Resubmit the supplied input to retry.")


@app.post("/api/checks/files", status_code=201)
async def create_check_from_files(files: list[UploadFile] = File(...)) -> dict[str, Any]:
    if len(files) > 3:
        raise HTTPException(413, "Maximum 3 files per analysis")
    pieces: list[str] = []
    for file in files:
        text, description = await read_upload(file)
        pieces.append(f"[Artifact: {file.filename}; {description}]\n{text}")
    if not pieces:
        raise HTTPException(422, "Add one or more supported files")
    return create_check(CheckRequest(text="\n\n".join(pieces)[:MAX_TEXT]))


@app.post("/api/checks/upload", status_code=201)
async def create_check_with_artifacts(
    files: list[UploadFile] = File(default=[]),
    text: str = Form(default=""),
    listing_url: str = Form(default=""),
    source_urls: str = Form(default=""),
) -> dict[str, Any]:
    if len(files) > 3:
        raise HTTPException(413, "Maximum 3 files per analysis")
    pieces = [text.strip()] if text.strip() else []
    for file in files:
        extracted, description = await read_upload(file)
        pieces.append(f"[Artifact: {file.filename}; {description}]\n{extracted}")
    sources = [item.strip() for item in re.split(r"[\n,]+", source_urls) if item.strip()]
    try:
        payload = CheckRequest(text="\n\n".join(pieces)[:MAX_TEXT], listing_url=listing_url.strip() or None, source_urls=sources[:3])
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return create_check(payload)


@app.get("/api/checks/{run_id}")
def read_check(run_id: str) -> dict[str, Any]:
    return get_run(run_id)


@app.get("/api/checks")
def list_checks() -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute("SELECT id,created_at,updated_at,status,stage,source_count,error FROM runs ORDER BY created_at DESC LIMIT 20").fetchall()
    return [dict(row) for row in rows]


@app.patch("/api/checks/{run_id}/claims")
def edit_claim(run_id: str, payload: ClaimUpdate) -> dict[str, Any]:
    label = payload.label
    with connect() as db:
        exists = db.execute("SELECT 1 FROM claims WHERE run_id=? AND label=?", (run_id,label)).fetchone()
        if not exists:
            raise HTTPException(404, "Claim not found")
        db.execute("UPDATE claims SET value=? WHERE run_id=? AND label=?", (payload.value,run_id,label))
        claims = [dict(r) for r in db.execute("SELECT label,value,artifact_id FROM claims WHERE run_id=? ORDER BY rowid", (run_id,))]
        source_rows = [dict(r) for r in db.execute("SELECT id,excerpt FROM sources WHERE run_id=? ORDER BY rowid", (run_id,))]
        db.execute("DELETE FROM findings WHERE run_id=?", (run_id,))
        findings = build_findings(claims, [item["id"] for item in source_rows])
        findings.extend(compare_source_claims([{"id": item["id"], "text": item["excerpt"]} for item in source_rows if item["excerpt"]]))
        db.executemany("INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)", [(f["id"],run_id,f["rule_id"],f["severity"],f["state"],f["title"],f["explanation"],f["evidence"],None) for f in findings])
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
        writer.writerow([safe_cell("Source"), safe_cell(source["url"]), safe_cell(f"{source['status']}: {source['detail']}")])
    return Response(buffer.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="roleproof-{run_id}.csv"'})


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

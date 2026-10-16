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
from .config import DB_PATH, MAX_ANALYSIS_SECONDS, MAX_FILE, MAX_NETWORK_REQUESTS, MAX_PAGE_BYTES, MAX_PAGES, MAX_REDIRECTS, MAX_TEXT, MAX_URLS, ROOT, URL_FETCH_ENABLED

DB_PATH.parent.mkdir(parents=True, exist_ok=True)

@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="RoleProof", version="0.1.0", description="Evidence-first opportunity review API", lifespan=lifespan)
allowed_origins = [x.strip() for x in os.getenv("ROLEPROOF_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000,http://127.0.0.1:8000").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Content-Type"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "[::1]", "api"])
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


class TextExtractor(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"script", "style", "noscript", "svg", "template"}:
            self.skip += 1
        elif tag in {"p", "br", "div", "li", "h1", "h2", "h3", "tr"}:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "noscript", "svg", "template"} and self.skip:
            self.skip -= 1
        elif tag in {"p", "li", "h1", "h2", "h3", "tr"}:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self.skip:
            self.parts.append(data)


def validate_url(value: str) -> tuple[str, str, int, str]:
    if len(value) > 2048:
        raise ValueError("Source URL exceeds the 2,048-character limit")
    try:
        parsed = urlsplit(value)
        host = (parsed.hostname or "").rstrip(".").encode("idna").decode("ascii")
        port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
    except (ValueError, UnicodeError):
        raise ValueError("Invalid source URL") from None
    if parsed.scheme.lower() not in {"http", "https"} or not host or parsed.username or parsed.password:
        raise ValueError("Only public HTTP or HTTPS URLs without credentials are supported")
    if port != (443 if parsed.scheme.lower() == "https" else 80):
        raise ValueError("Only standard HTTP and HTTPS ports are supported")
    if any(ord(ch) < 32 for ch in value):
        raise ValueError("Invalid control character in URL")
    path = parsed.path or "/"
    if not path.startswith("/"):
        path = "/" + path
    target = path + ("?" + parsed.query if parsed.query else "")
    return parsed.scheme.lower(), host, port, target


def report_url(value: str) -> str:
    """Remove common credential-like query parameters before retaining URL metadata."""
    try:
        parsed = urlsplit(value)
        private_keys = {"token", "access_token", "auth", "authorization", "key", "api_key", "password", "session", "code", "signature", "sig"}
        query = [(key, val) for key, val in parse_qsl(parsed.query, keep_blank_values=True) if key.casefold() not in private_keys]
        safe_netloc = parsed.netloc.rsplit("@", 1)[-1]
        return urlunsplit((parsed.scheme, safe_netloc, parsed.path, urlencode(query, doseq=True), ""))
    except ValueError:
        return ""


def public_addresses(host: str, port: int) -> list[tuple[int, tuple[Any, ...]]]:
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise ValueError(f"DNS lookup failed: {exc.__class__.__name__}") from None
    result: list[tuple[int, tuple[Any, ...]]] = []
    for family, socktype, proto, _, sockaddr in infos:
        try:
            ip = ipaddress.ip_address(sockaddr[0].split("%")[0])
        except ValueError:
            raise ValueError("Source host did not resolve to a valid IP") from None
        if not ip.is_global:
            raise ValueError("Private, local, and reserved network addresses are blocked")
        result.append((family, sockaddr))
    if not result:
        raise ValueError("Source host did not resolve")
    return result


def fetch_once(url: str, deadline: float | None = None, budget: dict[str, int] | None = None) -> tuple[int, dict[str, str], bytes]:
    if deadline is not None and time.monotonic() >= deadline:
        raise ValueError("Analysis time budget reached before source retrieval")
    if budget is not None:
        if budget["remaining"] <= 0:
            raise ValueError("Analysis network-request limit reached")
        budget["remaining"] -= 1
    scheme, host, port, target = validate_url(url)
    addresses = public_addresses(host, port)
    last_error: Exception | None = None
    for family, sockaddr in addresses[:4]:
        sock: socket.socket | None = None
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            timeout = min(5, max(0.1, deadline - time.monotonic())) if deadline is not None else 5
            sock.settimeout(timeout)
            sock.connect(sockaddr)  # Connect to the validated IP, avoiding a second DNS lookup.
            if not ipaddress.ip_address(sock.getpeername()[0].split("%")[0]).is_global:
                raise ValueError("Connected address is not public")
            if scheme == "https":
                sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
                timeout = min(5, max(0.1, deadline - time.monotonic())) if deadline is not None else 5
                sock.settimeout(timeout)
            try:
                is_ipv6 = ipaddress.ip_address(host).version == 6
            except ValueError:
                is_ipv6 = False
            host_display = f"[{host}]" if is_ipv6 else host
            host_header = host_display if port == (443 if scheme == "https" else 80) else f"{host_display}:{port}"
            request = (f"GET {target} HTTP/1.1\r\nHost: {host_header}\r\nUser-Agent: RoleProof/0.1 (+local evidence review)\r\nAccept: text/html,application/xhtml+xml;q=0.9\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n").encode("ascii", "strict")
            sock.sendall(request)
            response = http.client.HTTPResponse(sock)
            response.begin()
            headers = {key.lower(): value for key, value in response.getheaders()}
            body = response.read(MAX_PAGE_BYTES + 1)
            if len(body) > MAX_PAGE_BYTES:
                raise ValueError("Source response exceeded the 128 KB limit")
            return response.status, headers, body
        except (OSError, ssl.SSLError, http.client.HTTPException, UnicodeError) as exc:
            last_error = exc
        finally:
            if sock:
                sock.close()
    raise ValueError(f"Source could not be retrieved: {(last_error.__class__.__name__ if last_error else 'NetworkError')}")


def fetch_public(url: str, deadline: float | None = None, budget: dict[str, int] | None = None) -> tuple[str, str]:
    current = url
    for redirect in range(MAX_REDIRECTS + 1):
        status, headers, body = fetch_once(current, deadline, budget)
        if status in {301, 302, 303, 307, 308}:
            location = headers.get("location")
            if not location or redirect == MAX_REDIRECTS:
                raise ValueError("Source redirected too many times or omitted its redirect target")
            current = urljoin(current, location)
            validate_url(current)  # Every redirect is checked before it is followed.
            continue
        if status < 200 or status >= 300:
            raise ValueError(f"Source returned HTTP {status}")
        content_type = headers.get("content-type", "").lower()
        if not any(kind in content_type for kind in ("text/html", "application/xhtml+xml", "text/plain")):
            raise ValueError("Source is not an HTML or plain-text page")
        charset_match = re.search(r"charset=([\w.-]+)", content_type)
        charset = charset_match.group(1) if charset_match else "utf-8"
        text = body.decode(charset, errors="replace")
        if "html" in content_type:
            parser = TextExtractor()
            parser.feed(text)
            text = " ".join(" ".join(parser.parts).split())
        return report_url(current), text[:MAX_TEXT]
    raise ValueError("Source redirect limit exceeded")


def first(pattern: str, text: str, group: int = 1) -> str:
    match = re.search(pattern, text, flags=re.I | re.M)
    return re.sub(r"[.,;]+$", "", (match.group(group) if match else "").strip())


def extract_claims(text: str, artifact_id: str) -> list[dict[str, str]]:
    company = first(r"(?:^|\n)\s*([A-Z][A-Za-z0-9&.' -]{1,48}?)\s+(?:is hiring|is looking|seeks|careers|job opening)", text) or first(r"(?:company|employer)\s*[:\-]\s*([^\n]+)", text)
    role = first(r"(?:hiring|looking for|seeks|position(?:\s+is)?|role|job title)\s+(?:an?\s+)?([^\n.]{3,80})", text) or first(r"((?:Product|Software|Data|Marketing|Design|Research|Business|Engineering|Sales|Operations)[^\n.]{0,45}(?:Intern|Associate|Analyst|Engineer|Manager|Designer|Developer))", text)
    location = first(r"(?:location|based in|in)\s*[:\-]?\s*((?:Bengaluru|Bangalore|Mumbai|Delhi|New Delhi|Hyderabad|Pune|Chennai|Kolkata|Remote|India|[A-Z][a-z]+(?:,\s*[A-Z][a-z]+)?))", text)
    work = first(r"\b(remote|hybrid|on[- ]site|onsite)\b", text, 1)
    compensation = first(r"(?:stipend|salary|compensation|pay)\s*[:\-]?\s*((?:₹|INR|\$|USD|€|£)?\s?[\d,.]+\s*(?:k|K|LPA|per\s+(?:month|year|annum)|/\s*(?:month|year)|monthly|annually)?)", text)
    deadline = first(r"(?:apply by|deadline|applications? close(?:s)?|closing date)\s*[:\-]?\s*([^\n.]{3,50})", text)
    app_url = report_url(first(r"https?://[^\s)<>]+", text, 0))
    email = "; ".join(dict.fromkeys(re.findall(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", text, flags=re.I)))
    fee_parts = [part.strip() for part in re.split(r"(?<=[.!?])\s+|\n+", text) if re.search(r"application fee|registration fee|deposit|\bpay\b|payment|training fee|refundable equipment", part, re.I)]
    fee = " · ".join(dict.fromkeys(fee_parts))
    experience = first(r"(?:experience|years? of experience|required experience)\s*[:\-]?\s*([^\n.]{2,60})", text)
    promises = first(r"[^\n.!?]*(?:guaranteed job|guaranteed placement|100% placement|assured placement|earn\s+\$?\d)[^\n.!?]*", text, 0)
    values = [
        ("Company", company), ("Role title", role), ("Location / work mode", " · ".join(x for x in (location, work) if x)),
        ("Compensation", compensation), ("Application deadline", deadline), ("Application URL", app_url), ("Contact email", email),
        ("Payment / fee language", fee), ("Experience requirement", experience), ("Major promise", promises),
    ]
    return [{"label": label, "value": value or "Not found in supplied text", "artifact_id": artifact_id} for label, value in values]


def email_domain(value: str) -> str:
    match = re.search(r"@([^\s>]+)", value)
    return match.group(1).lower().rstrip(".") if match else ""


def host_domain(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().removeprefix("www.")
    except ValueError:
        return ""


def build_findings(claims: list[dict[str, str]], source_ids: list[str]) -> list[dict[str, str]]:
    c = {item["label"]: item["value"] for item in claims}
    refs = {item["label"]: item.get("artifact_id") for item in claims}
    def ref(label: str) -> str | None:
        value = refs.get(label)
        return value if value in source_ids else None
    findings: list[dict[str, str]] = []
    fee = c.get("Payment / fee language", "")
    if fee != "Not found in supplied text" and fee:
        fee_parts = [part.strip() for part in re.split(r"[·\n]+|(?<=[.!?])\s+", fee) if part.strip()]
        denied_parts = [part for part in fee_parts if re.search(r"no\s+(?:application|registration|training)\s+fee|no payment|no\s+fee", part, re.I)]
        denial = bool(fee_parts) and len(denied_parts) == len(fee_parts)
        ask = any(re.search(r"request(?:ed)?|\bpay\b|deposit|transfer|send|payment|charge|fee\s+(?:is\s+)?(?:required|of)|₹|\$|\bINR\b", part, re.I) and not re.search(r"no\s+(?:application|registration|training)\s+fee|no payment|no\s+fee", part, re.I) for part in fee_parts)
        if ask:
            findings.append(finding("R-PAYMENT-01", "attention", "A payment or deposit is mentioned", "The supplied text includes a payment-related request. Verify any fee through an independently found official channel before paying.", fee, ref("Payment / fee language")))
        elif denial:
            findings.append(finding("R-PAYMENT-01", "consistent", "The text says no application fee is required", "This statement comes from the supplied material and has not been independently verified.", fee, ref("Payment / fee language")))
    contact = c.get("Contact email", "")
    email_doms = list(dict.fromkeys(re.findall(r"@([^\s;>]+)", contact.lower()))) if contact != "Not found in supplied text" else []
    app_url = c.get("Application URL", "")
    app_dom = host_domain(app_url) if app_url != "Not found in supplied text" else ""
    mismatched_domains = [dom for dom in email_doms if app_dom and dom != app_dom]
    if mismatched_domains and app_dom:
        findings.append(finding("R-DOMAIN-01", "attention", "Contact and application domains differ", "The supplied contact email and application URL use different domains. Recruiters may use an agency or separate system; confirm authorization with the employer.", f"Email domains: {', '.join(email_doms)} · Application domain: {app_dom}", ref("Application URL") or ref("Contact email")))
    elif any(dom in {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com"} for dom in email_doms):
        findings.append(finding("R-EMAIL-01", "attention", "A personal email provider is listed", "The contact uses a general email provider. This alone does not establish authenticity; verify the recruiter through an official company channel.", contact, ref("Contact email")))
    promise = c.get("Major promise", "")
    if promise and promise != "Not found in supplied text":
        findings.append(finding("R-PROMISE-01", "attention", "A broad guarantee appears in the text", "Review this promise carefully and ask for specific, verifiable terms before relying on it.", promise, ref("Major promise")))
    company = c.get("Company", "")
    if company != "Not found in supplied text":
        findings.append(finding("R-SOURCE-01", "open", "Company identity is not independently confirmed", "A company name was found in supplied material. This check does not verify its identity or ownership.", company, ref("Company")))
    if not findings:
        findings.append(finding("R-SCOPE-01", "open", "No high-signal rule matched", "That does not establish that the opportunity is safe. The review is limited to supplied artifacts and configured rules.", "No configured rule produced a finding."))
    findings.append(finding("R-AUTH-01", "open", "Recruiter authorization remains open", "The available evidence does not establish whether the recruiter is authorized. Find a trusted company contact independently.", "No independent authorization source was checked."))
    return findings


def compare_source_claims(artifacts: list[dict[str, str]]) -> list[dict[str, str | None]]:
    comparisons: list[dict[str, str | None]] = []
    for label in ("Company", "Location / work mode", "Compensation", "Application deadline"):
        observed: list[tuple[str, str]] = []
        for artifact in artifacts:
            value = next((item["value"] for item in extract_claims(artifact["text"], artifact["id"]) if item["label"] == label), "")
            if value and value != "Not found in supplied text":
                observed.append((artifact["id"], value))
        distinct = []
        seen: set[str] = set()
        for source_id, value in observed:
            normalized = re.sub(r"\s+", " ", value.casefold().strip(" .,:;"))
            if normalized not in seen:
                seen.add(normalized)
                distinct.append((source_id, value))
        if len(distinct) > 1:
            first_source, first_value = distinct[0]
            second_source, second_value = distinct[1]
            comparisons.append(finding("R-CONFLICT-01", "conflict", f"{label} differs across supplied sources", "The sources contain different extracted values for this detail. Check both excerpts and confirm which, if either, is current.", f"{first_source}: {first_value} · {second_source}: {second_value}", second_source))
    return comparisons


def finding(rule: str, state: str, title: str, explanation: str, evidence: str, source_id: str | None = None) -> dict[str, str | None]:
    return {"id": str(uuid.uuid4()), "rule_id": rule, "severity": "medium" if state == "attention" else "info", "state": state, "title": title, "explanation": explanation, "evidence": evidence[:1000], "source_id": source_id}


def extract_pdf(content: bytes) -> tuple[str, str]:
    if not content.startswith(b"%PDF-"):
        raise ValueError("File does not have a PDF signature")
    try:
        import fitz  # PyMuPDF is optional for the static prototype.
    except ImportError:
        raise ValueError("PDF extraction is unavailable. Install the optional PyMuPDF dependency.") from None
    try:
        doc = fitz.open(stream=content, filetype="pdf")
    except Exception:
        raise ValueError("PDF could not be opened or is malformed") from None
    if doc.page_count > MAX_PAGES:
        raise ValueError(f"PDF exceeds the {MAX_PAGES}-page limit")
    text = "\n".join(page.get_text("text") for page in doc)
    if not text.strip():
        raise ValueError("No selectable PDF text was found. OCR is not configured in this local build.")
    return text[:MAX_TEXT], f"PDF text extracted from {doc.page_count} page(s)"


def extract_image(content: bytes, filename: str) -> tuple[str, str]:
    is_png = content.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = content.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpeg):
        raise ValueError("Image does not have a PNG or JPEG signature")
    try:
        from PIL import Image, ImageOps
        import pytesseract
    except ImportError:
        raise ValueError("Image OCR is unavailable. Install the optional Pillow and pytesseract packages plus the Tesseract binary.") from None
    import io
    try:
        with Image.open(io.BytesIO(content)) as source:
            if source.width * source.height > 30_000_000:
                raise ValueError("Image exceeds the 30 megapixel limit")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((2400, 2400))
            text = pytesseract.image_to_string(image, timeout=8)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"OCR could not process this image ({exc.__class__.__name__})") from None
    if not text.strip():
        raise ValueError("OCR did not detect readable text in this image")
    return text[:MAX_TEXT], "OCR text extracted from image; verify it against the original"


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


async def read_upload(file: UploadFile) -> tuple[str, str]:
    name = (file.filename or "upload").lower()
    if not (name.endswith(".pdf") or name.endswith(".txt") or name.endswith(".png") or name.endswith(".jpg") or name.endswith(".jpeg")):
        raise HTTPException(415, "Only PDF, UTF-8 text, PNG, and JPEG files are supported")
    content = await file.read(MAX_FILE + 1)
    if len(content) > MAX_FILE:
        raise HTTPException(413, "Each file is limited to 5 MB")
    if name.endswith(".pdf"):
        try:
            return (*extract_pdf(content),)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
    if name.endswith((".png", ".jpg", ".jpeg")):
        try:
            return extract_image(content, name)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Text file must use UTF-8 encoding") from None
    return text[:MAX_TEXT], "UTF-8 text file"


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

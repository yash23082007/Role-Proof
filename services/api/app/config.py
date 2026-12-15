from pathlib import Path
import os

ROOT = Path(__file__).resolve().parents[3]
DB_PATH = Path(os.getenv("ROLEPROOF_DB", str(ROOT / "data" / "roleproof.sqlite3")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
MAX_TEXT = 30_000
MAX_FILE = 5 * 1024 * 1024
MAX_UPLOAD_REQUEST_BYTES = 16 * 1024 * 1024
MAX_URLS = 4
MAX_REDIRECTS = 3
MAX_PAGE_BYTES = 128 * 1024
MAX_PAGES = 10
MAX_NETWORK_REQUESTS = 8
MAX_ANALYSIS_SECONDS = 25
URL_FETCH_ENABLED = os.getenv("URL_FETCH_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}

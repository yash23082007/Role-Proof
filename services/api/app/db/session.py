from __future__ import annotations

import contextlib
import datetime as dt
import sqlite3
from collections.abc import Iterator
from pathlib import Path

from ..config import DB_PATH


def connect(db_path: Path | None = None) -> sqlite3.Connection:
    target = db_path or DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(target, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    return db


@contextlib.contextmanager
def db_session(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    db = connect(db_path)
    try:
        with db:
            yield db
    finally:
        db.close()


def _ensure_column(db: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {row["name"] for row in db.execute(f"PRAGMA table_info({table})")}
    if column not in cols:
        db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db(db_path: Path | None = None) -> None:
    with db_session(db_path) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS runs (
            id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
            status TEXT NOT NULL, stage TEXT NOT NULL, source_count INTEGER NOT NULL DEFAULT 0,
            text_chars INTEGER NOT NULL DEFAULT 0, report_json TEXT NOT NULL, error TEXT
        );
        CREATE TABLE IF NOT EXISTS claims (
            run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            label TEXT NOT NULL, value TEXT NOT NULL, artifact_id TEXT NOT NULL,
            original_value TEXT, edited_at TEXT,
            PRIMARY KEY(run_id, label)
        );
        CREATE TABLE IF NOT EXISTS sources (
            id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            url TEXT, kind TEXT NOT NULL, status TEXT NOT NULL, retrieved_at TEXT NOT NULL,
            excerpt TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '',
            filename TEXT, char_count INTEGER NOT NULL DEFAULT 0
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
        _ensure_column(db, "runs", "owner", "TEXT NOT NULL DEFAULT ''")
        db.execute("CREATE INDEX IF NOT EXISTS idx_runs_owner_date ON runs(owner,created_at)")
        _ensure_column(db, "claims", "original_value", "TEXT")
        _ensure_column(db, "claims", "edited_at", "TEXT")
        db.execute("UPDATE claims SET original_value = value WHERE original_value IS NULL")
        _ensure_column(db, "sources", "filename", "TEXT")
        _ensure_column(db, "sources", "char_count", "INTEGER NOT NULL DEFAULT 0")
        db.execute(
            "UPDATE runs SET status='failed',stage='interrupted',updated_at=?,"
            "error='The local process stopped before this run finished. Resubmit the supplied input to retry.' "
            "WHERE status='running'",
            (dt.datetime.now(dt.timezone.utc).isoformat(),),
        )

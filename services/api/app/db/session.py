from __future__ import annotations
import datetime as dt
import sqlite3
from ..config import DB_PATH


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
        CREATE TABLE IF NOT EXISTS run_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL, status TEXT NOT NULL, stage TEXT NOT NULL
        );
        """)
        db.execute("UPDATE runs SET status='failed',stage='interrupted',updated_at=?,error='The local process stopped before this run finished. Resubmit the supplied input to retry.' WHERE status='running'", (dt.datetime.now(dt.timezone.utc).isoformat(),))

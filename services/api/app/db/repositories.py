from __future__ import annotations
import datetime as dt
import json
from typing import Any
from fastapi import HTTPException
from .session import connect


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

def persist_report(report: dict[str, Any], status: str, stage: str, text_chars: int, error: str | None = None) -> None:
    with connect() as db:
        db.execute("UPDATE runs SET updated_at=?,status=?,stage=?,text_chars=?,report_json=?,error=? WHERE id=?", (dt.datetime.now(dt.timezone.utc).isoformat(), status, stage, text_chars, json.dumps({k:v for k,v in report.items() if k not in {"claims","sources","findings"}}), error, report["id"]))

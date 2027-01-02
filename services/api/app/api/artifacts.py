import datetime as dt

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from ..verification.rules import prefer_claim

router = APIRouter(prefix="/api/v1/checks", tags=["artifacts"])


@router.post("/{run_id}/artifacts", status_code=202)
async def add_artifacts(run_id: str, files: list[UploadFile] = File(...)):
    from .. import main as api

    report = api.get_run(run_id)
    if not files or len(files) > 3:
        raise HTTPException(413 if len(files) > 3 else 422, "Add between one and three supported files")
    if report["status"] != "completed":
        raise HTTPException(409, "Only a completed review can be updated.")

    prepared = await api.prepare_upload_artifacts(files)
    return await run_in_threadpool(append_files, run_id, prepared)


def append_files(run_id: str, prepared: list[dict]):
    from .. import main as api

    now = dt.datetime.now(dt.timezone.utc).isoformat()
    additions = []
    extracted = {}
    for item in prepared:
        additions.append((item["id"], run_id, None, item["kind"], "supplied", now, item["excerpt"], item["detail"], item["filename"], item["char_count"]))
        extracted[item["id"]] = api.extract_claims(item["text"], item["id"])

    with api.connect() as db:
        api.lock_completed_run(db, run_id)
        count = db.execute("SELECT COUNT(*) FROM sources WHERE run_id=?", (run_id,)).fetchone()[0]
        if count + len(prepared) > 8:
            raise HTTPException(413, "This review has reached its source limit")
        db.executemany(
            "INSERT INTO sources(id,run_id,url,kind,status,retrieved_at,excerpt,detail,filename,char_count) VALUES(?,?,?,?,?,?,?,?,?,?)",
            additions,
        )
        existing = {row["label"]: dict(row) for row in db.execute("SELECT * FROM claims WHERE run_id=?", (run_id,))}
        # Keep original conflicts and compare additions against original values.
        # A user correction and a truncated excerpt are not document evidence.
        originals = {}
        for row in existing.values():
            originals.setdefault(row["artifact_id"], []).append({"label": row["label"], "value": row["original_value"]})
        for fields in extracted.values():
            for claim in fields:
                if not prefer_claim(existing.get(claim["label"]), claim):
                    continue
                db.execute(
                    "INSERT OR REPLACE INTO claims(run_id,label,value,artifact_id,original_value,edited_at) VALUES(?,?,?,?,?,NULL)",
                    (run_id, claim["label"], claim["value"], claim["artifact_id"], claim["value"]),
                )
                existing[claim["label"]] = claim
        claims = [dict(row) for row in db.execute("SELECT label,value,artifact_id,original_value FROM claims WHERE run_id=? ORDER BY rowid", (run_id,))]
        sources = [dict(row) for row in db.execute("SELECT id,COALESCE(filename,url,'Supplied text') AS label FROM sources WHERE run_id=? ORDER BY rowid", (run_id,))]
        db.execute("DELETE FROM findings WHERE run_id=? AND rule_id!='R-CONFLICT-01'", (run_id,))
        conflicts = {
            (row["title"], row["evidence"], row["source_id"])
            for row in db.execute("SELECT title,evidence,source_id FROM findings WHERE run_id=? AND rule_id='R-CONFLICT-01'", (run_id,))
        }
        findings = api.build_findings(claims, [source["id"] for source in sources])
        findings.extend(
            f for f in api.compare_source_claims(sources, originals | extracted)
            if (f["title"], f["evidence"], f.get("source_id")) not in conflicts
        )
        db.executemany(
            "INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)",
            [(item["id"], run_id, item["rule_id"], item["severity"], item["state"], item["title"], item["explanation"], item["evidence"], item.get("source_id")) for item in findings],
        )
        db.execute("UPDATE runs SET updated_at=?,source_count=?,text_chars=text_chars+? WHERE id=? AND owner=?",
                   (now, len(sources), sum(item["char_count"] for item in prepared), run_id, api.owner.get()))
    return api.get_run(run_id)

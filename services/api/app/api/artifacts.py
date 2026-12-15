import datetime as dt

from fastapi import APIRouter, File, HTTPException, UploadFile

router = APIRouter(prefix="/api/v1/checks", tags=["artifacts"])


@router.post("/{run_id}/artifacts", status_code=202)
async def add_artifacts(run_id: str, files: list[UploadFile] = File(...)):
    from .. import main as api

    report = api.get_run(run_id)
    if not files or len(files) > 3:
        raise HTTPException(413 if len(files) > 3 else 422, "Add between one and three supported files")
    source_ids = {item["id"] for item in report["sources"]}
    if len(source_ids) + len(files) > 8:
        raise HTTPException(413, "This review has reached its source limit")

    prepared = await api.prepare_upload_artifacts(files)
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    additions = []
    claim_additions = []
    for item in prepared:
        additions.append((item["id"], run_id, None, item["kind"], "supplied", now, item["excerpt"], item["detail"], item["filename"], item["char_count"]))
        claim_additions.extend(api.extract_claims(item["text"], item["id"]))

    with api.connect() as db:
        db.executemany(
            "INSERT INTO sources(id,run_id,url,kind,status,retrieved_at,excerpt,detail,filename,char_count) VALUES(?,?,?,?,?,?,?,?,?,?)",
            additions,
        )
        existing = {row["label"]: row for row in db.execute("SELECT label,value,artifact_id FROM claims WHERE run_id=?", (run_id,))}
        for claim in claim_additions:
            if claim["label"] not in existing or existing[claim["label"]]["value"] == "Not found in supplied text":
                db.execute(
                    "INSERT OR REPLACE INTO claims(run_id,label,value,artifact_id,original_value,edited_at) VALUES(?,?,?,?,?,NULL)",
                    (run_id, claim["label"], claim["value"], claim["artifact_id"], claim["value"]),
                )
                existing[claim["label"]] = claim
        claims = [dict(row) for row in db.execute("SELECT label,value,artifact_id FROM claims WHERE run_id=? ORDER BY rowid", (run_id,))]
        sources = [dict(row) for row in db.execute("SELECT id,url,kind,status,retrieved_at,excerpt,detail,filename,char_count FROM sources WHERE run_id=? ORDER BY rowid", (run_id,))]
        db.execute("DELETE FROM findings WHERE run_id=?", (run_id,))
        findings = api.build_findings(claims, [source["id"] for source in sources])
        findings.extend(api.compare_source_claims(api.source_comparison_inputs(sources)))
        db.executemany(
            "INSERT INTO findings(id,run_id,rule_id,severity,state,title,explanation,evidence,source_id) VALUES(?,?,?,?,?,?,?,?,?)",
            [(item["id"], run_id, item["rule_id"], item["severity"], item["state"], item["title"], item["explanation"], item["evidence"], item.get("source_id")) for item in findings],
        )
        db.execute("UPDATE runs SET updated_at=?,stage='complete',status='completed',source_count=? WHERE id=?", (now, len(sources), run_id))
    return api.get_run(run_id)

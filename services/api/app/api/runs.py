from fastapi import APIRouter, Query

router = APIRouter(prefix="/api/v1/runs", tags=["runs"])


@router.get("/{run_id}")
def get_run(run_id: str):
    from .. import main as api
    return api.get_run(run_id)


@router.get("/{run_id}/events")
def get_run_events(run_id: str, after: int = Query(default=0, ge=0)):
    from .. import main as api
    api.get_run(run_id)  # Preserve the same 404 behavior as the report endpoint.
    with api.connect() as db:
        rows = db.execute(
            "SELECT id,created_at,status,stage FROM run_events WHERE run_id=? AND id>? ORDER BY id LIMIT 100",
            (run_id, after),
        ).fetchall()
    items = [dict(row) for row in rows]
    return {"items": items, "next": items[-1]["id"] if items else after}

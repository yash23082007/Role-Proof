from fastapi import APIRouter
from fastapi.responses import Response

router = APIRouter(prefix="/api/v1/checks", tags=["reports"])


@router.get("/{run_id}/evidence")
def list_evidence(run_id: str):
    from .. import main as api
    return {"items": api.get_run(run_id)["sources"]}


@router.get("/{run_id}/report")
def get_report(run_id: str):
    from .. import main as api
    return api.get_run(run_id)


@router.get("/{run_id}/export.json")
def export_json(run_id: str):
    from .. import main as api
    return Response(api.json.dumps(api.get_run(run_id), ensure_ascii=False, indent=2), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="roleproof-{run_id}.json"'})


@router.get("/{run_id}/export.csv")
def export_csv(run_id: str):
    from .. import main as api
    return api.export_csv(run_id)

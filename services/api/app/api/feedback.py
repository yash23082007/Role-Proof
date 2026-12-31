import datetime as dt
import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/checks", tags=["feedback"])


class FeedbackRequest(BaseModel):
    kind: Literal["useful", "incorrect_match", "could_not_verify"]
    note: str = Field(default="", max_length=300)


@router.post("/{run_id}/feedback", status_code=201)
def submit_feedback(run_id: str, payload: FeedbackRequest):
    from .. import main as api

    feedback_id = str(uuid.uuid4())
    created_at = dt.datetime.now(dt.timezone.utc).isoformat()
    with api.connect() as db:
        api.lock_completed_run(db, run_id)
        db.execute("INSERT INTO feedback(id,run_id,kind,note,created_at) VALUES(?,?,?,?,?)", (feedback_id, run_id, payload.kind, payload.note.strip(), created_at))
    return {"id": feedback_id, "run_id": run_id, "kind": payload.kind, "created_at": created_at}

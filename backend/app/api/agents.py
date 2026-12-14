from pydantic import BaseModel
from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse

from app.db.database import get_run, list_runs
from app.models.schemas import SimulationParams
from app.services.agent_orchestrator import run_workflow

router = APIRouter(prefix="/api", tags=["agents"])


class RunRequest(BaseModel):
    params: SimulationParams | None = None
    extra_note: str | None = ""


@router.post("/agents/run")
async def agents_run(req: RunRequest):
    params = req.params or SimulationParams()
    extra_note = req.extra_note or ""

    async def event_gen():
        async for evt in run_workflow(params, extra_note):
            import json
            yield {"event": evt["event"], "data": json.dumps(evt, ensure_ascii=False)}

    return EventSourceResponse(event_gen())


@router.get("/history")
def get_history(limit: int = 20):
    return {"items": list_runs(limit=limit)}


@router.get("/history/{run_id}")
def get_history_one(run_id: str):
    row = get_run(run_id)
    if not row:
        raise HTTPException(status_code=404, detail="run_id not found")
    return row

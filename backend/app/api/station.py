from fastapi import APIRouter

from app.models.schemas import SimulationParams, StationSnapshot
from app.services.physics_engine import simulate

router = APIRouter(prefix="/api/station", tags=["station"])


@router.get("/snapshot", response_model=StationSnapshot)
def get_snapshot() -> StationSnapshot:
    return simulate(SimulationParams())


@router.post("/simulate", response_model=StationSnapshot)
def post_simulate(params: SimulationParams) -> StationSnapshot:
    return simulate(params)

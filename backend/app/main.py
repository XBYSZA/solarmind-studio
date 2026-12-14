from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.agents import router as agents_router
from app.api.station import router as station_router
from app.api.upload import router as upload_router
from app.core.config import settings
from app.db.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SolarMind Studio API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(station_router)
app.include_router(agents_router)
app.include_router(upload_router)


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "SolarMind Studio API",
        "mode": settings.mode_label,
        "version": "0.1.0",
    }

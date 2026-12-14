from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field


class SimulationParams(BaseModel):
    dust_intensity: float = Field(28.0, ge=0, le=100, description="沙尘强度 0-100")
    cloud_cover: float = Field(15.0, ge=0, le=100, description="云层遮挡 0-100")
    ambient_temp_c: float = Field(32.0, ge=15, le=55, description="环境温度 °C")
    electricity_price_cny: float = Field(
        0.68, ge=0.3, le=1.2, description="分时电价元/kWh"
    )
    cleaning_cost_per_zone_cny: float = Field(
        650.0, ge=200, le=2000, description="分区清洗成本元/次"
    )


PanelStatus = Literal["normal", "dust", "hotspot"]
ZoneLabel = Literal["A", "B", "C", "D"]


class PanelState(BaseModel):
    id: str
    zone: ZoneLabel
    row: int = Field(ge=0, le=5)
    col: int = Field(ge=0, le=7)
    status: PanelStatus
    dust_ratio: float = Field(ge=0, le=100, description="积灰率 0-100%")
    temperature_c: float
    rated_kw: float = 5.0
    power_kw: float
    pv_health_score: float = Field(ge=0, le=100)
    fault_reason: str | None = None


class HourlyForecastPoint(BaseModel):
    hour: str = Field(pattern=r"^\d{2}:00$")
    irradiance_wm2: float
    ideal_kw: float
    actual_kw: float
    lower_ci_kw: float
    upper_ci_kw: float


class ZoneSummary(BaseModel):
    zone: ZoneLabel
    avg_health: float
    dust_rate_pct: float
    hotspot_count: int
    daily_loss_cny: float


class StationKPI(BaseModel):
    total_capacity_kw: float
    current_power_kw: float
    pr_efficiency_pct: float
    avg_health_score: float
    normal_count: int
    dust_count: int
    hotspot_count: int
    daily_loss_kwh: float
    daily_loss_cny: float


class StationSnapshot(BaseModel):
    params: SimulationParams
    kpi: StationKPI
    panels: list[PanelState]
    forecast_24h: list[HourlyForecastPoint]
    zone_summary: list[ZoneSummary]
    timestamp: datetime

import math
from datetime import datetime, timezone

import numpy as np

from app.models.schemas import (
    HourlyForecastPoint,
    PanelState,
    SimulationParams,
    StationKPI,
    StationSnapshot,
    ZoneSummary,
)

RATED_KW_PER_PANEL = 5.0
GRID_ROWS = 6
GRID_COLS = 8
TOTAL_PANELS = GRID_ROWS * GRID_COLS
TOTAL_CAPACITY_KW = RATED_KW_PER_PANEL * TOTAL_PANELS

ZONE_MAP = {
    (0, 0): "A",
    (0, 1): "B",
    (1, 0): "C",
    (1, 1): "D",
}


def _zone_of(row: int, col: int) -> str:
    block_row = row // 3  # 0..5 -> 0 (rows 0-2), 1 (rows 3-5)
    block_col = col // 4  # 0..7 -> 0 (cols 0-3), 1 (cols 4-7)
    return ZONE_MAP[(block_row, block_col)]


def _base_dust_profile(row: int, col: int, zone: str) -> float:
    # 场站空间聚集特征：B/C 区（中下）边缘更易积灰；靠近边缘列的行积灰略高。
    edge = 0.0
    if col == 0 or col == GRID_COLS - 1:
        edge += 6.0
    if row == 0 or row == GRID_ROWS - 1:
        edge += 4.0
    zone_bias = {"A": 0.0, "B": 9.0, "C": 12.0, "D": 3.0}[zone]
    return zone_bias + edge


def _hotspot_map() -> set[tuple[int, int]]:
    # 固定位置热斑点，模拟真实失配簇。
    return {(1, 5), (2, 2), (4, 6), (5, 1)}


def simulate(params: SimulationParams) -> StationSnapshot:
    rng = np.random.default_rng(20261214)

    hotspot_cells = _hotspot_map()

    panels: list[PanelState] = []
    cloud = params.cloud_cover / 100.0
    dust = params.dust_intensity / 100.0

    for row in range(GRID_ROWS):
        for col in range(GRID_COLS):
            zone = _zone_of(row, col)
            panel_id = f"{zone}-{row * GRID_COLS + col + 1:02d}"

            base_dust = _base_dust_profile(row, col, zone)
            dust_ratio = float(
                np.clip(base_dust * (0.4 + dust) + rng.normal(0, 2.5), 0.0, 100.0)
            )

            is_hotspot = (row, col) in hotspot_cells

            # 温度：环境 + 0.028 × 日间平均辐照度（以 800 W/m² 为日间基准）
            irradiance_ref = 800.0 * (1.0 - 0.6 * cloud)
            cell_temp = params.ambient_temp_c + 0.028 * irradiance_ref
            if is_hotspot:
                cell_temp += float(rng.uniform(15.0, 28.0))
            cell_temp = float(cell_temp)

            # 温度衰减：超过 25°C 按 -0.38%/°C
            temp_loss = max(0.0, cell_temp - 25.0) * 0.0038

            # 积灰透光率衰减：每 10% 积灰约衰减 4% 功率
            dust_loss = (dust_ratio / 100.0) * 0.4

            # 云遮遮挡
            cloud_loss = cloud * 0.55

            # 热斑失配折损 35%-55%
            hotspot_loss = float(rng.uniform(0.35, 0.55)) if is_hotspot else 0.0

            derate = (1 - temp_loss) * (1 - dust_loss) * (1 - cloud_loss) * (1 - hotspot_loss)
            power_kw = RATED_KW_PER_PANEL * derate

            # 健康分：100 起步，按各项损失扣分
            health = 100.0 - (
                temp_loss * 30
                + dust_loss * 50
                + cloud_loss * 20
                + hotspot_loss * 70
            )
            health = float(np.clip(health, 0.0, 100.0))

            if is_hotspot:
                status = "hotspot"
                fault_reason = "热斑失配：温度异常升高，功率下降 35%-55%"
            elif dust_ratio >= 35.0:
                status = "dust"
                fault_reason = f"积灰超标 {dust_ratio:.1f}%，建议分区清洗"
            else:
                status = "normal"
                fault_reason = None

            panels.append(
                PanelState(
                    id=panel_id,
                    zone=zone,  # type: ignore[arg-type]
                    row=row,
                    col=col,
                    status=status,  # type: ignore[arg-type]
                    dust_ratio=round(dust_ratio, 2),
                    temperature_c=round(cell_temp, 2),
                    rated_kw=RATED_KW_PER_PANEL,
                    power_kw=round(power_kw, 3),
                    pv_health_score=round(health, 2),
                    fault_reason=fault_reason,
                )
            )

    # ---------- 24h 钟形辐照度曲线 ----------
    irradiance_peak = 1000.0 * (1.0 - cloud)
    daylight_center = 12.0
    daylight_sigma = 3.0

    forecast_24h: list[HourlyForecastPoint] = []
    total_ideal_kwh = 0.0
    total_actual_kwh = 0.0

    for h in range(24):
        x = (h - daylight_center) / daylight_sigma
        irr = max(0.0, irradiance_peak * math.exp(-(x * x)))
        # 云遮再叠加一次随机扰动
        irr = max(0.0, irr * (1.0 - rng.normal(0, 0.05) * cloud))

        ideal_kw = TOTAL_CAPACITY_KW * (irr / 1000.0)
        # 取正午（12点）组件实际折损系数代表小时级实际
        noon_temp = params.ambient_temp_c + 0.028 * irradiance_peak
        temp_loss_h = max(0.0, noon_temp - 25.0) * 0.0038
        dust_loss_h = (dust_ratio_daily_avg(panels) / 100.0) * 0.4
        derate_h = (1 - temp_loss_h) * (1 - dust_loss_h) * (1 - cloud * 0.55)
        actual_kw = ideal_kw * derate_h

        spread = 0.12 + 0.08 * cloud + 0.05 * dust
        lower = max(0.0, actual_kw * (1 - spread))
        upper = actual_kw * (1 + spread)

        total_ideal_kwh += ideal_kw
        total_actual_kwh += actual_kw

        forecast_24h.append(
            HourlyForecastPoint(
                hour=f"{h:02d}:00",
                irradiance_wm2=round(irr, 1),
                ideal_kw=round(ideal_kw, 2),
                actual_kw=round(actual_kw, 2),
                lower_ci_kw=round(lower, 2),
                upper_ci_kw=round(upper, 2),
            )
        )

    # ---------- KPI ----------
    current_power_kw = sum(p.power_kw for p in panels)
    avg_health = sum(p.pv_health_score for p in panels) / TOTAL_PANELS
    normal_count = sum(1 for p in panels if p.status == "normal")
    dust_count = sum(1 for p in panels if p.status == "dust")
    hotspot_count = sum(1 for p in panels if p.status == "hotspot")

    daily_loss_kwh = round(total_ideal_kwh - total_actual_kwh, 2)
    daily_loss_cny = round(daily_loss_kwh * params.electricity_price_cny, 2)

    # 正午等效 PR
    noon_irr = max(1.0, irradiance_peak)
    pr = (
        current_power_kw / (TOTAL_CAPACITY_KW * (noon_irr / 1000.0)) * 100.0
        if noon_irr > 1
        else 0.0
    )
    pr_efficiency_pct = float(np.clip(pr, 0.0, 100.0))

    kpi = StationKPI(
        total_capacity_kw=TOTAL_CAPACITY_KW,
        current_power_kw=round(current_power_kw, 2),
        pr_efficiency_pct=round(pr_efficiency_pct, 2),
        avg_health_score=round(avg_health, 2),
        normal_count=normal_count,
        dust_count=dust_count,
        hotspot_count=hotspot_count,
        daily_loss_kwh=daily_loss_kwh,
        daily_loss_cny=daily_loss_cny,
    )

    # ---------- 分区汇总 ----------
    zone_summary: list[ZoneSummary] = []
    for z in ["A", "B", "C", "D"]:
        zp = [p for p in panels if p.zone == z]
        avg_h = sum(p.pv_health_score for p in zp) / len(zp)
        dust_rate = sum(p.dust_ratio for p in zp) / len(zp)
        hc = sum(1 for p in zp if p.status == "hotspot")
        # 该分区日损失按其功率占比线性摊分
        zone_share = sum(p.power_kw for p in zp) / TOTAL_CAPACITY_KW
        z_loss_cny = daily_loss_cny * (1 - zone_share)
        zone_summary.append(
            ZoneSummary(
                zone=z,  # type: ignore[arg-type]
                avg_health=round(avg_h, 2),
                dust_rate_pct=round(dust_rate, 2),
                hotspot_count=hc,
                daily_loss_cny=round(z_loss_cny, 2),
            )
        )

    return StationSnapshot(
        params=params,
        kpi=kpi,
        panels=panels,
        forecast_24h=forecast_24h,
        zone_summary=zone_summary,
        timestamp=datetime.now(timezone.utc),
    )


def dust_ratio_daily_avg(panels: list[PanelState]) -> float:
    return sum(p.dust_ratio for p in panels) / len(panels)

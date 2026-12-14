"""
多模态解析：
1) 光伏板图片视觉特征：真实读取 RGB 像素分布，估算积灰占比 / 热斑高亮簇比例。
2) 气象/功率 CSV：严格校验 hour,irradiance_wm2,actual_kw 三列与取值范围。
"""

from __future__ import annotations

import io
import csv
from typing import Any

from PIL import Image
import numpy as np


ALLOWED_IMAGE_MIME = {"image/jpeg", "image/png", "image/webp"}


def analyze_panel_image(raw: bytes) -> dict[str, Any]:
    """基于真实像素分布估算积灰 / 热斑特征。"""
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    # 降采样加速统计
    img.thumbnail((160, 160))
    arr = np.asarray(img, dtype=np.float32) / 255.0
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    brightness = (r + g + b) / 3.0
    # 黄褐像素：R > G > B，且亮度偏低
    dusty_mask = (r > g) & (g > b) & (brightness < 0.55) & (brightness > 0.15)
    estimated_dust_ratio = float(np.round(float(dusty_mask.mean()) * 100, 2))

    # 热斑高亮：R 远高于 G/B，亮度 > 0.65
    hotspot_mask = (r > 0.75) & (g < 0.55) & (b < 0.45)
    hotspot_pixel_ratio = float(np.round(float(hotspot_mask.mean()) * 100, 3))
    hotspot_detected = hotspot_pixel_ratio > 1.5

    # 视觉摘要
    if hotspot_detected and estimated_dust_ratio > 30:
        visual_summary = (
            f"图像检出 {hotspot_pixel_ratio:.2f}% 高热像素簇，叠加 {estimated_dust_ratio:.1f}% 黄褐积灰，"
            "疑似热斑 + 重度积灰混合工况，建议优先检修并组织清洗。"
        )
    elif hotspot_detected:
        visual_summary = (
            f"图像检出 {hotspot_pixel_ratio:.2f}% 高热像素簇（R 通道显著抬升），疑似热斑，"
            "建议旁路二极管检修与红外复测。"
        )
    elif estimated_dust_ratio > 30:
        visual_summary = (
            f"图像黄褐像素质占比 {estimated_dust_ratio:.1f}%，分布均匀，符合沙尘积灰特征，"
            "建议安排分区清洗。"
        )
    else:
        visual_summary = (
            f"图像整体亮度正常，黄褐像素 {estimated_dust_ratio:.1f}%、热斑像素 {hotspot_pixel_ratio:.2f}%，"
            "未发现明显视觉异常。"
        )

    # 建议的沙盘参数
    suggested_params = {
        "dust_intensity": float(np.clip(estimated_dust_ratio, 0, 100)),
        "ambient_temp_c": float(
            32.0 + (18.0 if hotspot_detected else 0.0)
        ),
        "cloud_cover": 15.0,
        "electricity_price_cny": 0.68,
        "cleaning_cost_per_zone_cny": 650.0,
    }

    return {
        "estimated_dust_ratio": estimated_dust_ratio,
        "hotspot_pixel_ratio": hotspot_pixel_ratio,
        "hotspot_detected": hotspot_detected,
        "visual_summary": visual_summary,
        "suggested_params": suggested_params,
    }


def parse_telemetry_csv(raw: bytes) -> dict[str, Any]:
    """严格校验 CSV：必需 hour,irradiance_wm2,actual_kw 三列。"""
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError("CSV 缺少表头")

    required = ["hour", "irradiance_wm2", "actual_kw"]
    missing = [c for c in required if c not in reader.fieldnames]
    if missing:
        raise ValueError(f"CSV 缺少必需列：{missing}")

    rows: list[dict[str, Any]] = []
    for i, row in enumerate(reader, start=2):
        try:
            hour_raw = str(row["hour"]).strip()
            if len(hour_raw) == 5 and hour_raw.endswith(":00"):
                hour_label = hour_raw
            else:
                hh = int(float(hour_raw))
                hour_label = f"{hh:02d}:00"

            irr = float(row["irradiance_wm2"])
            act = float(row["actual_kw"])
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"第 {i} 行数据格式错误：{exc}") from exc

        if not (0 <= irr <= 1200):
            raise ValueError(f"第 {i} 行 irradiance_wm2={irr} 超出 [0,1200]")
        if not (0 <= act <= 500):
            raise ValueError(f"第 {i} 行 actual_kw={act} 超出 [0,500] kW")

        rows.append({
            "hour": hour_label,
            "irradiance_wm2": round(irr, 2),
            "actual_kw": round(act, 3),
        })

    if len(rows) == 0:
        raise ValueError("CSV 没有有效数据行")

    peak = max(rows, key=lambda r: r["actual_kw"])
    avg_irr = round(sum(r["irradiance_wm2"] for r in rows) / len(rows), 2)
    ideal_peak = max(r["irradiance_wm2"] for r in rows) / 1000.0 * 240.0
    peak_actual = peak["actual_kw"]
    deviation = round(1 - peak_actual / ideal_peak, 3) if ideal_peak > 0 else 0.0

    return {
        "rows": rows,
        "stats": {
            "peak_hour": peak["hour"],
            "peak_actual_kw": peak_actual,
            "avg_irradiance_wm2": avg_irr,
            "ideal_peak_kw_estimate": round(ideal_peak, 2),
            "peak_deviation": deviation,
            "rows_count": len(rows),
        },
    }


def build_sample_csv() -> str:
    """生成标准 24h 示例 CSV 文本。"""
    lines = ["hour,irradiance_wm2,actual_kw"]
    for h in range(24):
        # 钟形辐照度
        import math
        x = (h - 12.0) / 3.0
        irr = max(0.0, round(950.0 * math.exp(-(x * x)), 1))
        act = round(irr / 1000.0 * 240.0 * 0.78, 2)
        lines.append(f"{h:02d}:00,{irr},{act}")
    return "\n".join(lines) + "\n"


def build_sample_image(case: str) -> bytes:
    """动态生成合成光伏板积灰或红外热斑 PNG。"""
    w, h = 200, 300
    img = Image.new("RGB", (w, h), (30, 60, 110))
    arr = np.asarray(img).copy()

    if case == "dust":
        # 黄褐积灰覆盖：均匀偏黄褐色 + 随机斑驳
        rng = np.random.default_rng(42)
        noise = rng.normal(0, 18, (h, w, 3))
        base = np.array([175, 140, 80], dtype=np.float32)
        arr = (base + noise).clip(0, 255).astype(np.uint8)
    elif case == "hotspot":
        # 正常蓝灰底 + 中央热斑高亮簇
        base = np.array([35, 70, 120], dtype=np.float32)
        arr = np.tile(base, (h, w, 1))
        cy, cx = h // 2, w // 2
        yy, xx = np.ogrid[:h, :w]
        dist = ((yy - cy) ** 2 + (xx - cx) ** 2) ** 0.5
        mask = dist < 40
        arr[mask] = np.array([230, 90, 40], dtype=np.float32)
        # 边缘衰减
        edge = (dist >= 40) & (dist < 70)
        arr[edge] = np.array([120, 80, 70], dtype=np.float32)
    else:
        raise ValueError(f"未知样本 case: {case}")

    out = Image.fromarray(arr.astype(np.uint8), "RGB")
    buf = io.BytesIO()
    out.save(buf, format="PNG")
    return buf.getvalue()

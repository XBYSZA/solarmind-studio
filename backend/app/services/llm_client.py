"""
双轨推理客户端：
- Live 模式：httpx 异步流式调用 OpenAI 兼容 /chat/completions。
- Demo 模式：基于实时 StationSnapshot 动态生成光伏领域推理片段。
- Live 异常自动平滑降级到 Demo 推理，不中断流。
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncIterator

import httpx

from app.core.config import settings
from app.models.schemas import StationSnapshot


async def stream_llm(
    *,
    agent_id: str,
    prompt: str,
    snapshot: StationSnapshot,
) -> AsyncIterator[dict[str, Any]]:
    """Yield {'content': str} chunks. 自动选择 live / demo。"""

    if not settings.demo_mode and settings.openai_api_key:
        try:
            async for chunk in _stream_live(prompt):
                yield {"content": chunk, "source": "live"}
            return
        except Exception as exc:
            yield {
                "content": f"[Live 调用异常，自动降级到 Demo 推理：{exc}]\n",
                "source": "degraded",
            }

    async for chunk in _stream_demo(agent_id, snapshot):
        yield {"content": chunk, "source": "demo"}


# ---------------- Live ----------------

async def _stream_live(prompt: str) -> AsyncIterator[str]:
    ctx = _ground_truth_context()
    full_prompt = f"{ctx}\n\n任务：{prompt}\n"
    payload = {
        "model": settings.openai_model,
        "messages": [
            {"role": "system", "content": "你是资深光伏运维 AI Agent，使用简洁中文、数字、结构化结论。"},
            {"role": "user", "content": full_prompt},
        ],
        "stream": True,
        "temperature": 0.3,
    }
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }
    url = f"{settings.openai_base_url.rstrip('/')}/chat/completions"

    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                try:
                    obj = json.loads(data)
                    delta = obj["choices"][0]["delta"].get("content", "")
                    if delta:
                        yield delta
                except (json.JSONDecodeError, KeyError, IndexError):
                    continue


def _ground_truth_context() -> str:
    return (
        "【Ground-Truth 约束】禁止虚构功率、温度、板编号。"
        "所有数字必须来自下游注入的当前场站遥测快照（panels / kpi / forecast_24h）。"
        "若未知，宁可不报数字。"
    )


# ---------------- Demo ----------------

async def _stream_demo(
    agent_id: str, snap: StationSnapshot
) -> AsyncIterator[str]:
    """基于实时 snapshot 动态拼装推理片段，按小段吐字模拟流式。"""
    text = _build_demo_thinking(agent_id, snap)
    buf = ""
    for ch in text:
        buf += ch
        # 每 ~12 字吐出一次，配合小 sleep
        if len(buf) >= 12:
            yield buf
            buf = ""
            await asyncio.sleep(0.03)
    if buf:
        yield buf


def _build_demo_thinking(agent_id: str, snap: StationSnapshot) -> str:
    p = snap.params
    kpi = snap.kpi
    panels = snap.panels
    hotspots = [x for x in panels if x.status == "hotspot"]
    dusts = [x for x in panels if x.status == "dust"]

    if agent_id == "diagnosis":
        ids = ", ".join(x.id for x in hotspots) or "无"
        dust_zones = sorted({x.zone for x in dusts}) or "无"
        return (
            f"[scan_station_telemetry] 已抓取 48 块组件遥测快照。"
            f"当前环境温度 {p.ambient_temp_c:.1f}°C，沙尘强度 {p.dust_intensity:.0f}%，云层遮挡 {p.cloud_cover:.0f}%。"
            f"热斑组件 {len(hotspots)} 块：{ids}。"
            f"重度积灰分区：{'/'.join(dust_zones)}。"
            f"诊断结论：热斑多由旁路二极管异常+局部温升引发，积灰带与沙尘强度 {p.dust_intensity:.0f}% 强相关，"
            f"建议优先处理热斑，其次对积灰分区组织清洗。"
        )

    if agent_id == "forecast":
        curve = snap.forecast_24h
        peak = max(curve, key=lambda x: x.actual_kw)
        loss_kwh = kpi.daily_loss_kwh
        loss_cny = kpi.daily_loss_cny
        return (
            f"[compute_24h_power_loss] 已基于 24h 钟形辐照度重算预测曲线。"
            f"午间峰值出现在 {peak.hour}，实际功率 {peak.actual_kw:.1f} kW，"
            f"90% CI [{peak.lower_ci_kw:.1f}, {peak.upper_ci_kw:.1f}] kW。"
            f"全日发电损失 {loss_kwh:.1f} kWh，折算经济损失 ¥{loss_cny:.2f}/天。"
            f"PR 效率 {kpi.pr_efficiency_pct:.1f}%。"
        )

    if agent_id == "dispatch":
        rows = []
        for z in snap.zone_summary:
            cost = p.cleaning_cost_per_zone_cny
            daily_loss = z.daily_loss_cny
            roi = (daily_loss * 7) / cost if cost > 0 else 0
            payback = cost / daily_loss if daily_loss > 0 else 9999
            rows.append(
                f"分区{z.zone}：日损失 ¥{daily_loss:.1f}，清洗成本 ¥{cost:.0f}，"
                f"7 天 ROI {roi:.2f}，回本 {payback:.1f} 天"
            )
        return (
            "[optimize_cleaning_roi] 已逐区计算清洗 ROI 并排序：\n"
            + "\n".join(rows)
            + "\n调度建议：优先对 ROI 最高且回本天数最短的分区安排本周清洗，"
            f"热斑组件 {len(hotspots)} 块同步列入紧急检修工单。"
        )

    if agent_id == "report":
        return (
            "已汇总感知诊断 / 功率预测 / 经济调度三方结论，"
            f"生成本次运维决策 Markdown 工单。场站当前总装机 {kpi.total_capacity_kw:.0f} kW，"
            f"实时功率 {kpi.current_power_kw:.1f} kW，平均 PV-Health {kpi.avg_health_score:.1f}。"
            "工单将包含热斑检修表、分区清洗 ROI 排期与后续跟踪建议。"
        )

    return ""

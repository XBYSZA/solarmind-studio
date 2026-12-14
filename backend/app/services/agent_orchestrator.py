"""
4-Agent 协同状态机：依次执行 diagnosis -> forecast -> dispatch -> report，
以异步生成器产出标准 SSE JSON 事件，最终调用 save_run 持久化到 SQLite。
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any, AsyncIterator

from app.core.config import settings
from app.db.database import save_run
from app.models.schemas import SimulationParams, StationSnapshot
from app.services.llm_client import stream_llm
from app.services.physics_engine import simulate

AGENTS = [
    {"id": "diagnosis", "name": "感知诊断 Agent", "tool": "scan_station_telemetry"},
    {"id": "forecast", "name": "功率预测 Agent", "tool": "compute_24h_power_loss"},
    {"id": "dispatch", "name": "经济调度 Agent", "tool": "optimize_cleaning_roi"},
    {"id": "report", "name": "工单报告 Agent", "tool": "render_work_order"},
]


def _ts() -> str:
    return datetime.now(timezone.utc).isoformat()


def _event(
    *,
    event: str,
    agent_id: str,
    agent_name: str,
    content: str = "",
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "event": event,
        "agent_id": agent_id,
        "agent_name": agent_name,
        "content": content,
        "payload": payload or {},
        "timestamp": _ts(),
    }


async def run_workflow(
    params: SimulationParams,
    extra_note: str = "",
) -> AsyncIterator[dict[str, Any]]:
    snap: StationSnapshot = simulate(params)
    summaries: dict[str, dict[str, Any]] = {}
    affected_panel_ids: list[str] = []
    run_id = f"run_{int(time.time())}"

    for agent in AGENTS:
        aid = agent["id"]
        aname = agent["name"]
        tool = agent["tool"]

        yield _event(event="agent_start", agent_id=aid, agent_name=aname)

        # tool_call
        tool_payload = _tool_payload(aid, snap)
        yield _event(
            event="tool_call",
            agent_id=aid,
            agent_name=aname,
            content=f"调用工具 {tool}",
            payload={"tool": tool, "result": tool_payload},
        )

        # 流式思考
        prompt = _agent_prompt(aid, extra_note)
        thinking_text = ""
        async for chunk in stream_llm(agent_id=aid, prompt=prompt, snapshot=snap):
            text = chunk.get("content", "")
            thinking_text += text
            yield _event(
                event="agent_thinking",
                agent_id=aid,
                agent_name=aname,
                content=text,
            )

        # 结构化输出
        if aid == "diagnosis":
            affected_panel_ids = [
                p.id for p in snap.panels if p.status in ("hotspot", "dust")
            ]
        output = _agent_output(aid, snap, tool_payload, affected_panel_ids)
        summaries[aid] = {
            "summary": thinking_text.strip()[:280],
            "output": output,
        }
        yield _event(
            event="agent_output",
            agent_id=aid,
            agent_name=aname,
            content=thinking_text.strip()[-200:] or "已完成",
            payload=output,
        )

    # report markdown
    report_md = _render_report_markdown(snap, summaries, extra_note)

    save_run(
        run_id=run_id,
        mode=settings.mode_label,
        params=params.model_dump(),
        kpi=snap.kpi.model_dump(),
        summary=summaries,
        report_markdown=report_md,
    )

    yield _event(
        event="workflow_complete",
        agent_id="report",
        agent_name="工单报告 Agent",
        content="推演完成，已写入历史工单库。",
        payload={
            "run_id": run_id,
            "report_markdown": report_md,
            "agents": summaries,
            "affected_panel_ids": affected_panel_ids,
        },
    )


def _tool_payload(agent_id: str, snap: StationSnapshot) -> dict[str, Any]:
    if agent_id == "diagnosis":
        return {
            "hotspot_ids": [p.id for p in snap.panels if p.status == "hotspot"],
            "dust_ids": [p.id for p in snap.panels if p.status == "dust"],
            "affected_count": snap.kpi.dust_count + snap.kpi.hotspot_count,
        }
    if agent_id == "forecast":
        return {
            "peak_hour": max(snap.forecast_24h, key=lambda x: x.actual_kw).hour,
            "daily_loss_kwh": snap.kpi.daily_loss_kwh,
            "daily_loss_cny": snap.kpi.daily_loss_cny,
            "pr_pct": snap.kpi.pr_efficiency_pct,
        }
    if agent_id == "dispatch":
        return {
            "zone_summary": [z.model_dump() for z in snap.zone_summary],
            "cleaning_cost_per_zone": snap.params.cleaning_cost_per_zone_cny,
        }
    if agent_id == "report":
        return {"tables_rendered": 3, "run_persisted": True}
    return {}


def _agent_prompt(agent_id: str, extra_note: str) -> str:
    extra = f"\n附加说明：{extra_note}" if extra_note else ""
    return {
        "diagnosis": "基于当前场站遥测快照，识别热斑/积灰组件并给出根因。",
        "forecast": "基于 24h 辐照度曲线与当前工况，量化功率与经济损失。",
        "dispatch": "逐区计算清洗 ROI、回本天数并排出最优清洗/检修顺序。",
        "report": "汇总诊断/预测/调度结论，生成 Markdown 运维工单。",
    }.get(agent_id, "") + extra


def _agent_output(
    agent_id: str,
    snap: StationSnapshot,
    tool_payload: dict[str, Any],
    affected_panel_ids: list[str],
) -> dict[str, Any]:
    if agent_id == "diagnosis":
        return {"affected_panel_ids": affected_panel_ids, **tool_payload}
    if agent_id == "forecast":
        return {**tool_payload}
    if agent_id == "dispatch":
        return {**tool_payload}
    if agent_id == "report":
        return {"run_persisted": True}
    return {}


def _render_report_markdown(
    snap: StationSnapshot,
    summaries: dict[str, dict[str, Any]],
    extra_note: str,
) -> str:
    kpi = snap.kpi
    lines: list[str] = []
    lines.append("# SolarMind Studio · 运维决策工单")
    lines.append("")
    lines.append(f"生成时间：{datetime.now(timezone.utc).isoformat()}")
    lines.append(f"运行模式：{settings.mode_label}")
    if extra_note:
        lines.append(f"附加说明：{extra_note}")
    lines.append("")
    lines.append("## 1. 场站 KPI 摘要")
    lines.append("")
    lines.append(f"- 总装机容量：{kpi.total_capacity_kw:.0f} kW")
    lines.append(f"- 实时发电功率：{kpi.current_power_kw:.1f} kW")
    lines.append(f"- PR 效率：{kpi.pr_efficiency_pct:.1f}%")
    lines.append(f"- 平均 PV-Health：{kpi.avg_health_score:.1f}")
    lines.append(
        f"- 板状态：正常 {kpi.normal_count} / 积灰 {kpi.dust_count} / 热斑 {kpi.hotspot_count}"
    )
    lines.append(f"- 日发电损失：{kpi.daily_loss_kwh:.1f} kWh")
    lines.append(f"- 日经济损失：¥ {kpi.daily_loss_cny:.2f}")
    lines.append("")
    lines.append("## 2. 紧急热斑检修表")
    lines.append("")
    hotspots = [p for p in snap.panels if p.status == "hotspot"]
    if not hotspots:
        lines.append("> 当前无热斑组件。")
    else:
        lines.append("| 板编号 | 分区 | 温度 (°C) | 功率 (kW) | Health | 建议 |")
        lines.append("| --- | --- | --- | --- | --- | --- |")
        for p in hotspots:
            lines.append(
                f"| {p.id} | {p.zone} | {p.temperature_c:.1f} | {p.power_kw:.2f} | {p.pv_health_score:.1f} | "
                f"{p.fault_reason or '检修' } |"
            )
    lines.append("")
    lines.append("## 3. 分区清洗 ROI 排期")
    lines.append("")
    lines.append("| 分区 | 平均 Health | 积灰率 (%) | 热斑数 | 日损失 (¥) | 7 天 ROI | 回本天数 |")
    lines.append("| --- | --- | --- | --- | --- | --- | --- |")
    cost = snap.params.cleaning_cost_per_zone_cny
    for z in snap.zone_summary:
        roi = (z.daily_loss_cny * 7) / cost if cost > 0 else 0
        payback = cost / z.daily_loss_cny if z.daily_loss_cny > 0 else 9999
        lines.append(
            f"| {z.zone} | {z.avg_health:.1f} | {z.dust_rate_pct:.1f} | {z.hotspot_count} | "
            f"{z.daily_loss_cny:.1f} | {roi:.2f} | {payback:.1f} |"
        )
    lines.append("")
    lines.append("## 4. 后续建议")
    lines.append("")
    lines.append("- 本周内完成热斑组件旁路二极管检修与接线复核。")
    lines.append("- 对 ROI 最高分区优先清洗，其它分区按 ROI 排序顺延。")
    lines.append("- 极端高温天气下增加午后巡检频次，监测温度异常。")
    lines.append("")
    lines.append("---")
    lines.append("> 本工单由 SolarMind Studio 多 Agent 协同引擎自动生成。")
    return "\n".join(lines)


def dump_sse_event(evt: dict[str, Any]) -> str:
    """把内部事件 dict 编码为 SSE 帧（event: xxx\\ndata: {...}\\n\\n）。"""
    return f"event: {evt['event']}\ndata: {json.dumps(evt, ensure_ascii=False)}\n\n"

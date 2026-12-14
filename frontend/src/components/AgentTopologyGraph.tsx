"use client";

import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { AgentId } from "@/types/solar";

type Status = "idle" | "running" | "done" | "error";

interface Props {
  status: Record<AgentId, Status>;
  elapsedMs?: number;
}

const AGENT_META: { id: AgentId; label: string; desc: string }[] = [
  { id: "diagnosis", label: "感知诊断 Agent", desc: "scan_station_telemetry" },
  { id: "forecast", label: "功率预测 Agent", desc: "compute_24h_power_loss" },
  { id: "dispatch", label: "经济调度 Agent", desc: "optimize_cleaning_roi" },
  { id: "report", label: "工单报告 Agent", desc: "render_work_order" },
];

function statusColor(s: Status): string {
  if (s === "running") return "#38BDF8";
  if (s === "done") return "#10B981";
  if (s === "error") return "#EF4444";
  return "#475569";
}

function CustomNode({
  data,
}: {
  data: { label: string; desc: string; status: Status; accent: string };
}) {
  const glow =
    data.status === "running"
      ? "0 0 12px rgba(56,189,248,0.65)"
      : data.status === "done"
        ? "0 0 8px rgba(16,185,129,0.45)"
        : "none";
  return (
    <div
      className="min-w-[160px] rounded-lg border px-3 py-2"
      style={{
        background: "#0F172A",
        borderColor: `${data.accent}66`,
        boxShadow: glow,
      }}
    >
      <Handle type="target" position={Position.Top} />
      <div className="text-xs font-medium text-slate-100">{data.label}</div>
      <div className="mt-0.5 font-mono text-[10px] text-slate-500">{data.desc}</div>
      <div
        className="mt-1 inline-block rounded-full px-2 py-0.5 font-mono text-[10px]"
        style={{
          background: `${data.accent}1a`,
          color: data.accent,
        }}
      >
        {data.status === "running"
          ? "● running"
          : data.status === "done"
            ? "✓ done"
            : data.status === "error"
              ? "✕ error"
              : "○ standby"}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export function AgentTopologyGraph({ status }: Props) {
  const nodes: Node[] = useMemo(
    () =>
      AGENT_META.map((a, i) => ({
        id: a.id,
        position: { x: 0, y: i * 90 },
        data: {
          label: a.label,
          desc: a.desc,
          status: status[a.id],
          accent: statusColor(status[a.id]),
        },
        type: "agent",
      })),
    [status],
  );

  const edges: Edge[] = useMemo(
    () =>
      AGENT_META.slice(0, -1).map((a, i) => ({
        id: `e-${a.id}-${AGENT_META[i + 1].id}`,
        source: a.id,
        target: AGENT_META[i + 1].id,
        animated: status[a.id] === "running" || status[AGENT_META[i + 1].id] === "running",
        style: { stroke: "rgba(56,189,248,0.55)", strokeWidth: 1.5 },
      })),
    [status],
  );

  return (
    <div className="h-[220px] w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={{ agent: CustomNode }}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
      >
        <Background color="rgba(56,189,248,0.06)" gap={16} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

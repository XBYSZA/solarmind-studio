"use client";

import { ScanSearch, LineChart, Wallet, FileText, Play } from "lucide-react";

const AGENTS = [
  { icon: ScanSearch, name: "感知诊断 Agent", color: "#38BDF8" },
  { icon: LineChart, name: "功率预测 Agent", color: "#10B981" },
  { icon: Wallet, name: "经济调度 Agent", color: "#F59E0B" },
  { icon: FileText, name: "工单报告 Agent", color: "#EF4444" },
];

export function AgentLane() {
  return (
    <div className="glow-card flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-slate-100">多 Agent 协同看板</div>
        <span className="rounded-full border border-border-glow px-2 py-0.5 font-mono text-[10px] text-slate-500">
          Phase 3 · 待接入
        </span>
      </div>

      <button
        disabled
        className="flex items-center justify-center gap-2 rounded-md border border-accent-ai/40 bg-accent-ai/10 py-2 text-sm text-accent-ai opacity-70"
      >
        <Play className="h-4 w-4" />
        启动多 Agent 联合诊断（SSE 接入中）
      </button>

      <div className="flex flex-1 flex-col justify-between gap-2">
        {AGENTS.map((a, i) => (
          <div
            key={a.name}
            className="flex items-center gap-3 rounded-md border border-border-glow bg-bg-base/60 px-3 py-2"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-md"
              style={{ background: `${a.color}1a`, color: a.color }}
            >
              <a.icon className="h-4 w-4" />
            </div>
            <div className="flex-1">
              <div className="text-xs text-slate-200">{a.name}</div>
              <div className="text-[10px] font-mono text-slate-500">
                node #{i + 1} · standby
              </div>
            </div>
            <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
          </div>
        ))}
      </div>
    </div>
  );
}

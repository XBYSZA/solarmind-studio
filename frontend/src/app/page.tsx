"use client";

import { useEffect, useState } from "react";
import {
  Hexagon,
  Box,
  Network,
  LineChart,
  SlidersHorizontal,
  CircleDot,
  RefreshCw,
} from "lucide-react";
import type { HealthResponse } from "@/types/solar";

const API_HEALTH = "http://localhost:8000/api/health";

type Status = "connecting" | "online" | "offline";

function useHealthPoll(intervalMs = 4000) {
  const [status, setStatus] = useState<Status>("connecting");
  const [data, setData] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(API_HEALTH, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as HealthResponse;
        if (cancelled) return;
        setData(json);
        setStatus("online");
      } catch {
        if (cancelled) return;
        setStatus("offline");
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [intervalMs]);

  return { status, data };
}

function StatusBadge() {
  const { status, data } = useHealthPoll();

  const dotColor =
    status === "online"
      ? "bg-emerald-400 shadow-[0_0_8px_#10b981]"
      : status === "offline"
        ? "bg-red-500 shadow-[0_0_8px_#ef4444]"
        : "bg-amber-400 shadow-[0_0_8px_#f59e0b]";

  const label =
    status === "online"
      ? data?.mode === "live"
        ? "LIVE MODE"
        : "DEMO MODE"
      : status === "offline"
        ? "OFFLINE"
        : "CONNECTING";

  return (
    <div className="flex items-center gap-3 rounded-full border border-border-glow bg-bg-card px-4 py-1.5 text-xs font-mono">
      <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
      <span className="tracking-wider text-slate-200">{label}</span>
      {data && (
        <span className="text-slate-500">v{data.version}</span>
      )}
      {status === "offline" && (
        <span className="ml-2 flex items-center gap-1 text-red-400/90">
          <RefreshCw className="h-3 w-3" />
          请重启后端: uvicorn app.main:app --port 8000
        </span>
      )}
    </div>
  );
}

const MODULES = [
  {
    icon: Box,
    title: "3D 场站数字孪生",
    desc: "6×8 光伏阵列 · 48 块组件 · A/B/C/D 分区 · 健康度热力映射 · 虚拟无人机/巡检车巡航",
    accent: "#38bdf8",
  },
  {
    icon: Network,
    title: "多 Agent 协同工作流",
    desc: "React Flow 拓扑 · SSE 流式思考链 · 感知诊断 → 功率预测 → 经济调度 → 工单报告",
    accent: "#10b981",
  },
  {
    icon: LineChart,
    title: "24h 功率预测曲线",
    desc: "ECharts 实时功率 · 分时电价联动 · 经济损失与清洗 ROI 估算",
    accent: "#f59e0b",
  },
  {
    icon: SlidersHorizontal,
    title: "What-If 沙盘控制条",
    desc: "沙尘强度 · 云层遮挡 · 环境温度 · 分时电价 · 清洗成本，实时联动 3D 与曲线",
    accent: "#ef4444",
  },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-border-glow bg-bg-card/60 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-glow bg-bg-base">
            <Hexagon className="h-5 w-5 text-accent-ai" />
          </div>
          <div>
            <div className="text-base font-semibold tracking-wide text-slate-100">
              SolarMind Studio
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Distributed PV · Multi-Agent O&amp;O · Digital Twin
            </div>
          </div>
        </div>
        <StatusBadge />
      </header>

      <section className="px-6 pt-8 pb-4">
        <h1 className="text-2xl font-semibold text-slate-100">
          启动控制台
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          深色工业科技风 · 默认演示模式（DEMO_MODE=true），无需 API Key 即可完整体验；切换
          <code className="mx-1 rounded bg-bg-card px-1.5 py-0.5 font-mono text-[12px] text-accent-ai">
            .env
          </code>
          即可接入 OpenAI 兼容大模型。
        </p>
      </section>

      <section className="grid flex-1 grid-cols-1 gap-4 px-6 pb-8 md:grid-cols-2">
        {MODULES.map((m) => (
          <article
            key={m.title}
            className="glow-card flex flex-col gap-3 p-5 transition-transform"
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg border"
                style={{
                  borderColor: `${m.accent}44`,
                  background: `${m.accent}14`,
                }}
              >
                <m.icon className="h-5 w-5" style={{ color: m.accent }} />
              </div>
              <div className="text-base font-medium text-slate-100">
                {m.title}
              </div>
              <CircleDot
                className="ml-auto h-3 w-3 text-slate-600"
                style={{ color: `${m.accent}88` }}
              />
            </div>
            <p className="text-sm leading-relaxed text-slate-400">{m.desc}</p>
            <div className="mt-auto flex items-center gap-2 text-[11px] font-mono text-slate-600">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: m.accent }}
              />
              placeholder · coming in next stage
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Hexagon, History, UploadCloud } from "lucide-react";
import { fetchSnapshot, postSimulate } from "@/lib/api";
import { KpiStrip } from "@/components/KpiStrip";
import { PowerForecastChart } from "@/components/PowerForecastChart";
import { WhatIfSandbox } from "@/components/WhatIfSandbox";
import { AgentWorkflowPanel } from "@/components/AgentWorkflowPanel";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { MultimodalUploadModal } from "@/components/MultimodalUploadModal";
import {
  DEFAULT_SIM_PARAMS,
  type CsvUploadResult,
  type HealthResponse,
  type SimulationParams,
  type StationSnapshot,
} from "@/types/solar";

const SolarStation3D = dynamic(
  () =>
    import("@/components/SolarStation3D").then((m) => ({
      default: m.SolarStation3D,
    })),
  { ssr: false, loading: () => <div className="glow-card h-[420px] animate-pulse" /> },
);

const API_HEALTH = "http://localhost:8000/api/health";

function useHealth() {
  const [status, setStatus] = useState<"online" | "offline">("offline");
  const [data, setData] = useState<HealthResponse | null>(null);
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(API_HEALTH, { cache: "no-store" });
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
    const id = setInterval(tick, 4000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  return { status, data };
}

export default function Home() {
  const { status, data } = useHealth();
  const [snap, setSnap] = useState<StationSnapshot | null>(null);
  const [params, setParams] = useState<SimulationParams>(DEFAULT_SIM_PARAMS);
  const [patrol, setPatrol] = useState(true);
  const [affectedIds, setAffectedIds] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [csvOverride, setCsvOverride] = useState<{ hour: string; actual_kw: number }[] | null>(null);

  const reload = useCallback(async (p: SimulationParams) => {
    try {
      const next = await postSimulate(p);
      setSnap(next);
    } catch {
      /* offline */
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const s = await fetchSnapshot();
        setSnap(s);
        setParams(s.params);
      } catch {
        /* offline */
      }
    })();
  }, []);

  const onParamsChange = useCallback(
    (next: SimulationParams) => {
      setParams(next);
      reload(next);
    },
    [reload],
  );

  const onResetCamera = useCallback(() => {
    window.dispatchEvent(new Event("solar:reset-camera"));
  }, []);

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

        <div className="flex items-center gap-3">
          <button
            onClick={() => setUploadOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-accent-ai/50 bg-accent-ai/10 px-3 py-1.5 text-xs text-accent-ai hover:bg-accent-ai/20"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            数据/图像导入
          </button>
          <button
            onClick={() => setHistoryOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-border-glow bg-bg-card px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
          >
            <History className="h-3.5 w-3.5 text-accent-ai" />
            历史工单
          </button>
          <div className="flex items-center gap-3 rounded-full border border-border-glow bg-bg-card px-4 py-1.5 text-xs font-mono">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                status === "online"
                  ? "bg-emerald-400 shadow-[0_0_8px_#10b981]"
                  : "bg-red-500 shadow-[0_0_8px_#ef4444]"
              }`}
            />
            <span className="tracking-wider text-slate-200">
              {status === "online"
                ? data?.mode === "live"
                  ? "LIVE MODE"
                  : "DEMO MODE"
                : "OFFLINE · 请重启 uvicorn"}
            </span>
            {data && <span className="text-slate-500">v{data.version}</span>}
          </div>
        </div>
      </header>

      <section className="space-y-3 px-6 py-4">
        <KpiStrip kpi={snap?.kpi ?? null} />
      </section>

      <section className="grid grid-cols-1 gap-3 px-6 pb-3 xl:grid-cols-[1fr_360px]">
        <SolarStation3D
          panels={snap?.panels ?? []}
          patrol={patrol}
          onTogglePatrol={() => setPatrol((v) => !v)}
          onResetCamera={onResetCamera}
          affectedIds={affectedIds}
        />
        <AgentWorkflowPanel params={params} onAffectedPanels={setAffectedIds} />
      </section>

      <section className="px-6 pb-3">
        <div className="glow-card p-2">
          <PowerForecastChart data={snap?.forecast_24h ?? []} csvOverride={csvOverride} />
        </div>
      </section>

      <section className="px-6 pb-6">
        <WhatIfSandbox params={params} onChange={onParamsChange} />
      </section>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onRestore={(p) => {
          setParams(p);
          reload(p);
        }}
      />
      <MultimodalUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onApplyImage={(p, _note) => {
          setParams(p);
          reload(p);
        }}
        onApplyCsv={(csv: CsvUploadResult) => {
          setCsvOverride(csv.rows);
        }}
      />
    </main>
  );
}

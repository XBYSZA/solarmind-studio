"use client";

import { Gauge, Zap, Activity, HeartPulse, AlertTriangle, Flame } from "lucide-react";
import type { StationKPI } from "@/types/solar";

export function KpiStrip({ kpi }: { kpi: StationKPI | null }) {
  const items = [
    {
      icon: Gauge,
      label: "总装机容量",
      value: kpi ? `${kpi.total_capacity_kw.toFixed(0)} kW` : "--",
      color: "#38BDF8",
    },
    {
      icon: Zap,
      label: "实时发电功率",
      value: kpi ? `${kpi.current_power_kw.toFixed(1)} kW` : "--",
      color: "#10B981",
    },
    {
      icon: Activity,
      label: "PR 效率",
      value: kpi ? `${kpi.pr_efficiency_pct.toFixed(1)} %` : "--",
      color: "#38BDF8",
    },
    {
      icon: HeartPulse,
      label: "平均 PV-Health",
      value: kpi ? `${kpi.avg_health_score.toFixed(1)}` : "--",
      color: "#10B981",
    },
    {
      icon: AlertTriangle,
      label: "积灰板数",
      value: kpi ? `${kpi.dust_count} / ${kpi.normal_count + kpi.dust_count + kpi.hotspot_count}` : "--",
      color: "#F59E0B",
    },
    {
      icon: Flame,
      label: "热斑板数",
      value: kpi ? `${kpi.hotspot_count}` : "--",
      color: "#EF4444",
    },
    {
      icon: Zap,
      label: "日经济损失",
      value: kpi ? `¥ ${kpi.daily_loss_cny.toFixed(1)} /天` : "--",
      color: "#EF4444",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
      {items.map((it) => (
        <div
          key={it.label}
          className="glow-card flex items-center gap-3 px-4 py-3"
        >
          <div
            className="flex h-9 w-9 items-center justify-center rounded-md"
            style={{ background: `${it.color}1a`, color: it.color }}
          >
            <it.icon className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              {it.label}
            </div>
            <div className="text-sm font-semibold text-slate-100">
              {it.value}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

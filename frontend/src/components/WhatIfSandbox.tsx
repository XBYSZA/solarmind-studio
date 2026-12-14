"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal, Sun, Wind, Flame } from "lucide-react";
import type { SimulationParams } from "@/types/solar";

interface Props {
  params: SimulationParams;
  onChange: (next: SimulationParams) => void;
}

const PRESETS: { name: string; icon: typeof Sun; value: SimulationParams }[] = [
  {
    name: "晴空标准",
    icon: Sun,
    value: {
      dust_intensity: 10,
      cloud_cover: 5,
      ambient_temp_c: 25,
      electricity_price_cny: 0.68,
      cleaning_cost_per_zone_cny: 650,
    },
  },
  {
    name: "沙尘暴侵袭",
    icon: Wind,
    value: {
      dust_intensity: 90,
      cloud_cover: 35,
      ambient_temp_c: 28,
      electricity_price_cny: 0.68,
      cleaning_cost_per_zone_cny: 1200,
    },
  },
  {
    name: "高温热斑高发",
    icon: Flame,
    value: {
      dust_intensity: 30,
      cloud_cover: 10,
      ambient_temp_c: 52,
      electricity_price_cny: 0.95,
      cleaning_cost_per_zone_cny: 800,
    },
  },
];

const SLIDERS: {
  key: keyof SimulationParams;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}[] = [
  { key: "dust_intensity", label: "沙尘强度", min: 0, max: 100, step: 1, unit: "%" },
  { key: "cloud_cover", label: "云层遮挡", min: 0, max: 100, step: 1, unit: "%" },
  { key: "ambient_temp_c", label: "环境温度", min: 15, max: 55, step: 1, unit: "°C" },
  { key: "electricity_price_cny", label: "分时电价", min: 0.3, max: 1.2, step: 0.01, unit: "元" },
  { key: "cleaning_cost_per_zone_cny", label: "清洗成本", min: 200, max: 2000, step: 10, unit: "元/次" },
];

export function WhatIfSandbox({ params, onChange }: Props) {
  const [local, setLocal] = useState<SimulationParams>(params);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setLocal(params);
  }, [params]);

  // 120ms debounce -> notify parent
  useEffect(() => {
    if (!dirty) return;
    const id = setTimeout(() => onChange(local), 120);
    return () => clearTimeout(id);
  }, [local, dirty, onChange]);

  return (
    <div className="glow-card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-100">
          <SlidersHorizontal className="h-4 w-4 text-accent-ai" />
          What-If 赛博沙盘
        </div>
        <div className="flex gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => {
                setLocal(p.value);
                setDirty(true);
              }}
              className="flex items-center gap-1 rounded-md border border-border-glow bg-bg-base px-2.5 py-1 text-[11px] text-slate-300 hover:border-accent-ai hover:text-accent-ai"
            >
              <p.icon className="h-3 w-3" />
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2 xl:grid-cols-5">
        {SLIDERS.map((s) => (
          <label key={s.key} className="flex flex-col gap-1 text-[11px]">
            <div className="flex justify-between text-slate-400">
              <span>{s.label}</span>
              <span className="font-mono text-accent-ai">
                {local[s.key].toFixed(s.step < 1 ? 2 : 0)} {s.unit}
              </span>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={local[s.key]}
              onChange={(e) => {
                setLocal((prev) => ({
                  ...prev,
                  [s.key]: parseFloat(e.target.value),
                }));
                setDirty(true);
              }}
              className="accent-[#38BDF8]"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import type { HourlyForecastPoint } from "@/types/solar";

interface Props {
  data: HourlyForecastPoint[];
  csvOverride?: { hour: string; actual_kw: number }[] | null;
}

export function PowerForecastChart({ data, csvOverride }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || data.length === 0) return;

    const hours = data.map((d) => d.hour);
    const ideal = data.map((d) => +d.ideal_kw.toFixed(2));
    const actual = data.map((d) => +d.actual_kw.toFixed(2));
    const lower = data.map((d) => +d.lower_ci_kw.toFixed(2));
    const upper = data.map((d) => +d.upper_ci_kw.toFixed(2));
    const bandSpread = data.map((_, i) => +(upper[i] - lower[i]).toFixed(2));

    // CSV 实测曲线：按小时对齐，缺失填 null
    const csvSeries = csvOverride
      ? hours.map((h) => {
          const found = csvOverride.find((r) => r.hour === h);
          return found ? +found.actual_kw.toFixed(2) : null;
        })
      : null;

    const series: Record<string, unknown>[] = [
      {
        name: "lower",
        type: "line",
        data: lower,
        stack: "ci-band",
        symbol: "none",
        lineStyle: { opacity: 0 },
        areaStyle: { opacity: 0 },
        tooltip: { show: false },
        z: 1,
      },
      {
        name: "90% 置信区间",
        type: "line",
        data: bandSpread,
        stack: "ci-band",
        symbol: "none",
        lineStyle: { opacity: 0 },
        areaStyle: { color: "rgba(56,189,248,0.20)" },
        z: 1,
      },
      {
        name: "理想无损功率",
        type: "line",
        data: ideal,
        symbol: "none",
        lineStyle: { color: "#38BDF8", type: "dashed", width: 1.5 },
        z: 2,
      },
      {
        name: "当前预测功率",
        type: "line",
        data: actual,
        smooth: true,
        symbol: "circle",
        symbolSize: 4,
        lineStyle: { color: "#38BDF8", width: 2.5 },
        areaStyle: { color: "rgba(56,189,248,0.10)" },
        z: 3,
      },
    ];

    if (csvSeries) {
      series.push({
        name: "CSV 实测曲线",
        type: "line",
        data: csvSeries,
        smooth: true,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { color: "#A855F7", width: 2.5 },
        z: 4,
      });
    }

    chart.setOption({
      backgroundColor: "transparent",
      title: {
        text: "24h 功率预测 · 90% 置信区间",
        textStyle: { color: "#e2e8f0", fontSize: 13, fontWeight: 500 },
        left: 8,
        top: 4,
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0F172A",
        borderColor: "rgba(56,189,248,0.3)",
        textStyle: { color: "#e2e8f0", fontSize: 12 },
      },
      legend: {
        textStyle: { color: "#94a3b8", fontSize: 11 },
        data: csvSeries
          ? ["理想无损功率", "当前预测功率", "90% 置信区间", "CSV 实测曲线"]
          : ["理想无损功率", "当前预测功率", "90% 置信区间"],
        right: 10,
        top: 4,
      },
      grid: { left: 40, right: 20, top: 40, bottom: 28 },
      xAxis: {
        type: "category",
        data: hours,
        axisLine: { lineStyle: { color: "#334155" } },
        axisLabel: { color: "#94a3b8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        name: "kW",
        nameTextStyle: { color: "#94a3b8", fontSize: 10 },
        axisLabel: { color: "#94a3b8", fontSize: 10 },
        splitLine: { lineStyle: { color: "rgba(56,189,248,0.08)" } },
      },
      series,
    });
  }, [data, csvOverride]);

  return <div ref={ref} className="h-[260px] w-full" />;
}

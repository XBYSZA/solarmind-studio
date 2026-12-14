"use client";

import { useEffect, useState } from "react";
import { History, X } from "lucide-react";
import { fetchHistory, fetchHistoryOne } from "@/lib/api";
import type { HistoryDetail, HistorySummary, SimulationParams } from "@/types/solar";
import { ReportModal } from "./ReportModal";

interface Props {
  open: boolean;
  onClose: () => void;
  onRestore: (params: SimulationParams) => void;
}

export function HistoryDrawer({ open, onClose, onRestore }: Props) {
  const [items, setItems] = useState<HistorySummary[]>([]);
  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchHistory()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <aside className="fixed right-0 top-0 z-50 flex h-full w-[380px] flex-col border-l border-border-glow bg-[#0F172A] shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-glow px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-slate-100">
            <History className="h-4 w-4 text-accent-ai" />
            历史推演工单
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto px-3 py-3">
          {loading ? (
            <div className="text-xs text-slate-500">加载中…</div>
          ) : items.length === 0 ? (
            <div className="text-xs text-slate-500">暂无历史记录</div>
          ) : (
            items.map((it) => (
              <div
                key={it.id}
                className="mb-2 rounded-md border border-border-glow bg-bg-base/60 p-3 text-xs"
              >
                <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-500">
                  <span>{new Date(it.created_at).toLocaleString()}</span>
                  <span
                    className="rounded px-1.5"
                    style={{
                      background:
                        it.mode === "demo"
                          ? "rgba(56,189,248,0.15)"
                          : "rgba(16,185,129,0.15)",
                      color: it.mode === "demo" ? "#38BDF8" : "#10B981",
                    }}
                  >
                    {it.mode}
                  </span>
                </div>
                <div className="text-slate-200">
                  日损失 ¥{it.kpi.daily_loss_cny.toFixed(1)} · 实时{" "}
                  {it.kpi.current_power_kw.toFixed(1)} kW · Health{" "}
                  {it.kpi.avg_health_score.toFixed(1)}
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={async () => {
                      const d = await fetchHistoryOne(it.id);
                      setDetail(d);
                    }}
                    className="rounded border border-border-glow px-2 py-0.5 text-[10px] text-slate-300 hover:border-accent-ai"
                  >
                    查看工单
                  </button>
                  <button
                    onClick={() => {
                      onRestore(it.params);
                      onClose();
                    }}
                    className="rounded border border-border-glow px-2 py-0.5 text-[10px] text-slate-300 hover:border-accent-ai"
                  >
                    恢复工况
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {detail && (
        <ReportModal
          open={true}
          markdown={detail.report_markdown}
          runId={detail.id}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play, FileText, Loader2, AlertTriangle } from "lucide-react";
import { postAgentsRun } from "@/lib/api";
import type {
  AgentId,
  AgentSseEvent,
  SimulationParams,
} from "@/types/solar";
import { AgentTopologyGraph } from "./AgentTopologyGraph";
import { ReportModal } from "./ReportModal";

type Status = "idle" | "running" | "done" | "error";

interface ThinkingLine {
  agent: AgentId;
  text: string;
}

interface ToolChip {
  agent: AgentId;
  tool: string;
  summary: string;
}

interface Props {
  params: SimulationParams;
  onAffectedPanels: (ids: string[]) => void;
}

export function AgentWorkflowPanel({ params, onAffectedPanels }: Props) {
  const [statusMap, setStatusMap] = useState<Record<AgentId, Status>>({
    diagnosis: "idle",
    forecast: "idle",
    dispatch: "idle",
    report: "idle",
  });
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [thinking, setThinking] = useState<ThinkingLine[]>([]);
  const [tools, setTools] = useState<ToolChip[]>([]);
  const [reportMd, setReportMd] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const startTs = useRef(0);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thinking]);

  const handleEvent = useCallback(
    (evt: AgentSseEvent) => {
      const aid = evt.agent_id;
      if (evt.event === "agent_start") {
        setStatusMap((s) => ({ ...s, [aid]: "running" }));
      } else if (evt.event === "tool_call") {
        const tool = (evt.payload.tool as string) ?? "tool";
        const result = evt.payload.result as Record<string, unknown>;
        setTools((t) => [
          ...t,
          {
            agent: aid,
            tool,
            summary: JSON.stringify(result ?? {}).slice(0, 120),
          },
        ]);
      } else if (evt.event === "agent_thinking") {
        setThinking((t) => [...t, { agent: aid, text: evt.content }]);
      } else if (evt.event === "agent_output") {
        setStatusMap((s) => ({ ...s, [aid]: "done" }));
        if (aid === "diagnosis") {
          const ids = (evt.payload.affected_panel_ids as string[]) ?? [];
          onAffectedPanels(ids);
        }
      } else if (evt.event === "workflow_complete") {
        const p = evt.payload as {
          run_id: string;
          report_markdown: string;
        };
        setRunId(p.run_id);
        setReportMd(p.report_markdown);
        setStatusMap((s) => ({ ...s, report: "done" }));
      } else if (evt.event === "error") {
        setStatusMap((s) => ({ ...s, [aid]: "error" }));
      }
    },
    [onAffectedPanels],
  );

  const start = useCallback(async () => {
    if (streamRef.current) return;
    streamRef.current = true;
    setRunning(true);
    setErrorMsg(null);
    setThinking([]);
    setTools([]);
    setReportMd(null);
    setRunId(null);
    setStatusMap({
      diagnosis: "idle",
      forecast: "idle",
      dispatch: "idle",
      report: "idle",
    });
    startTs.current = performance.now();
    timerRef.current = window.setInterval(() => {
      setElapsedMs(performance.now() - startTs.current);
    }, 100);
    try {
      await postAgentsRun(params, "Stage 3B 联调", handleEvent);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("agents run failed", err);
      setErrorMsg(`推演请求失败：${msg}（请确认后端 uvicorn 已在 :8000 启动）`);
      setStatusMap({
        diagnosis: "error",
        forecast: "idle",
        dispatch: "idle",
        report: "idle",
      });
    } finally {
      if (timerRef.current) window.clearInterval(timerRef.current);
      setElapsedMs(performance.now() - startTs.current);
      streamRef.current = false;
      setRunning(false);
    }
  }, [params, handleEvent]);

  return (
    <div className="glow-card flex h-[420px] flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-slate-100">多 Agent 协同工作流</div>
        <div className="font-mono text-[11px] text-slate-500">
          {running ? `● ${(elapsedMs / 1000).toFixed(1)}s` : "idle"}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={start}
          disabled={running}
          className={`flex flex-1 items-center justify-center gap-2 rounded-md border py-2 text-sm ${
            running
              ? "border-border-glow bg-bg-base text-slate-500"
              : "border-accent-ai/60 bg-accent-ai/15 text-accent-ai hover:bg-accent-ai/25"
          }`}
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              推演中…
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              启动多 Agent 联合诊断
            </>
          )}
        </button>
        <button
          onClick={() => setShowModal(true)}
          disabled={!reportMd}
          className={`flex items-center justify-center gap-1 rounded-md border px-3 py-2 text-xs ${
            reportMd
              ? "border-border-glow bg-bg-base text-slate-200 hover:border-accent-ai"
              : "border-border-glow bg-bg-base text-slate-600"
          }`}
        >
          <FileText className="h-4 w-4" />
          工单
        </button>
      </div>

      <AgentTopologyGraph status={statusMap} />

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="leading-relaxed">{errorMsg}</div>
        </div>
      )}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden rounded-md border border-border-glow bg-bg-base/60 px-3 py-2 text-[11px]"
      >
        {thinking.length === 0 && !running && (
          <div className="py-6 text-center text-slate-600">
            点击上方按钮启动多 Agent 流式推演
          </div>
        )}
        {tools.map((t, i) => (
          <div
            key={`tool-${i}`}
            className="mb-1 inline-block mr-2 rounded border border-accent-ai/30 bg-accent-ai/10 px-1.5 py-0.5 font-mono text-[10px] text-accent-ai"
          >
            [tool] {t.tool} · {t.summary.slice(0, 60)}
          </div>
        ))}
        {thinking.map((t, i) => (
          <div key={i} className="mb-0.5 leading-relaxed text-slate-300">
            <span className="mr-1 font-mono text-[10px] text-accent-ai">
              [{t.agent}]
            </span>
            {t.text}
          </div>
        ))}
        {running && (
          <div className="mt-1 inline-block h-3 w-1.5 animate-pulse bg-accent-ai" />
        )}
      </div>

      <ReportModal
        open={showModal}
        markdown={reportMd ?? ""}
        runId={runId ?? "unknown"}
        onClose={() => setShowModal(false)}
      />
    </div>
  );
}

"use client";

import { useState } from "react";
import { Copy, Download, X } from "lucide-react";

interface Props {
  open: boolean;
  markdown: string;
  runId: string;
  onClose: () => void;
}

export function ReportModal({ open, markdown, runId, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const download = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solarmind-${runId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-[720px] max-w-[92vw] flex-col rounded-xl border border-border-glow bg-[#0F172A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-glow px-5 py-3">
          <div>
            <div className="text-sm font-semibold text-slate-100">运维决策工单</div>
            <div className="font-mono text-[11px] text-slate-500">run_id: {runId}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copy}
              className="flex items-center gap-1 rounded-md border border-border-glow px-2.5 py-1 text-[11px] text-slate-200 hover:border-accent-ai"
            >
              <Copy className="h-3 w-3" />
              {copied ? "已复制" : "复制 Markdown"}
            </button>
            <button
              onClick={download}
              className="flex items-center gap-1 rounded-md border border-border-glow px-2.5 py-1 text-[11px] text-slate-200 hover:border-accent-ai"
            >
              <Download className="h-3 w-3" />
              下载 .md
            </button>
            <button
              onClick={onClose}
              className="rounded-md border border-border-glow p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <pre className="flex-1 overflow-auto px-5 py-4 font-mono text-[12px] leading-relaxed text-slate-200">
          {markdown}
        </pre>
      </div>
    </div>
  );
}

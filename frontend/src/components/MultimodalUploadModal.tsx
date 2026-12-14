"use client";

import { useRef, useState } from "react";
import { Upload, X, Image as ImageIcon, FileSpreadsheet, Download, Wand2 } from "lucide-react";
import {
  sampleCsvUrl,
  sampleImageUrl,
  uploadCsv,
  uploadImage,
} from "@/lib/api";
import type { CsvUploadResult, ImageDiagnosis, SimulationParams } from "@/types/solar";

interface Props {
  open: boolean;
  onClose: () => void;
  onApplyImage: (params: SimulationParams, note: string) => void;
  onApplyCsv: (csv: CsvUploadResult) => void;
}

export function MultimodalUploadModal({ open, onClose, onApplyImage, onApplyCsv }: Props) {
  const [tab, setTab] = useState<"image" | "csv">("image");
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [imgResult, setImgResult] = useState<ImageDiagnosis | null>(null);
  const [csvResult, setCsvResult] = useState<CsvUploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleImgFile = async (file: File) => {
    setError(null);
    setImgResult(null);
    setImgPreview(URL.createObjectURL(file));
    try {
      const r = await uploadImage(file);
      setImgResult(r);
    } catch (e) {
      setError(String(e));
    }
  };

  const loadSampleImage = async (caseType: "dust" | "hotspot") => {
    setError(null);
    setImgResult(null);
    const url = sampleImageUrl(caseType);
    setImgPreview(url);
    const blob = await fetch(url).then((r) => r.blob());
    const file = new File([blob], `sample_${caseType}.png`, { type: "image/png" });
    try {
      const r = await uploadImage(file);
      setImgResult(r);
    } catch (e) {
      setError(String(e));
    }
  };

  const handleCsvFile = async (file: File) => {
    setError(null);
    setCsvResult(null);
    try {
      const r = await uploadCsv(file);
      setCsvResult(r);
    } catch (e) {
      setError(String(e));
    }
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
          <div className="flex items-center gap-3">
            <Upload className="h-4 w-4 text-accent-ai" />
            <div className="text-sm font-semibold text-slate-100">多模态数据/图像导入</div>
          </div>
          <div className="flex gap-2 text-xs">
            <button
              onClick={() => setTab("image")}
              className={`rounded-md px-3 py-1 ${tab === "image" ? "bg-accent-ai/20 text-accent-ai" : "text-slate-400"}`}
            >
              图像视觉诊断
            </button>
            <button
              onClick={() => setTab("csv")}
              className={`rounded-md px-3 py-1 ${tab === "csv" ? "bg-accent-ai/20 text-accent-ai" : "text-slate-400"}`}
            >
              气象 CSV 导入
            </button>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4 text-sm">
          {error && (
            <div className="mb-3 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {tab === "image" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => imgInputRef.current?.click()}
                  className="flex items-center gap-1 rounded-md border border-border-glow px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
                >
                  <ImageIcon className="h-3 w-3" />
                  选择/拖拽图片
                </button>
                <button
                  onClick={() => loadSampleImage("dust")}
                  className="flex items-center gap-1 rounded-md border border-border-glow px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
                >
                  一键加载示例：沙尘积灰板
                </button>
                <button
                  onClick={() => loadSampleImage("hotspot")}
                  className="flex items-center gap-1 rounded-md border border-border-glow px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
                >
                  一键加载示例：红外热斑板
                </button>
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImgFile(f);
                  }}
                />
              </div>

              {imgPreview && (
                <img
                  src={imgPreview}
                  alt="preview"
                  className="h-[160px] rounded-md border border-border-glow object-contain bg-bg-base"
                />
              )}

              {imgResult && (
                <div className="rounded-md border border-border-glow bg-bg-base/60 p-3 text-xs">
                  <div className="mb-2 grid grid-cols-3 gap-3">
                    <div>
                      <div className="text-slate-500">估算积灰率</div>
                      <div className="font-mono text-base text-slate-100">
                        {imgResult.estimated_dust_ratio.toFixed(1)} %
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">热斑像素比</div>
                      <div className="font-mono text-base text-slate-100">
                        {imgResult.hotspot_pixel_ratio.toFixed(2)} %
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">热斑检出</div>
                      <div
                        className="font-mono text-base"
                        style={{
                          color: imgResult.hotspot_detected ? "#EF4444" : "#10B981",
                        }}
                      >
                        {imgResult.hotspot_detected ? "YES" : "NO"}
                      </div>
                    </div>
                  </div>
                  <div className="leading-relaxed text-slate-300">
                    {imgResult.visual_summary}
                  </div>
                  <button
                    onClick={() => {
                      onApplyImage(
                        imgResult.suggested_params,
                        `[图像诊断] ${imgResult.visual_summary}`,
                      );
                      onClose();
                    }}
                    className="mt-3 flex items-center gap-1 rounded-md border border-accent-ai/60 bg-accent-ai/15 px-3 py-1.5 text-xs text-accent-ai hover:bg-accent-ai/25"
                  >
                    <Wand2 className="h-3 w-3" />
                    应用到场站并联合诊断
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "csv" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => csvInputRef.current?.click()}
                  className="flex items-center gap-1 rounded-md border border-border-glow px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
                >
                  <FileSpreadsheet className="h-3 w-3" />
                  上传 CSV
                </button>
                <a
                  href={sampleCsvUrl()}
                  download="sample_telemetry_24h.csv"
                  className="flex items-center gap-1 rounded-md border border-border-glow px-3 py-1.5 text-xs text-slate-200 hover:border-accent-ai"
                >
                  <Download className="h-3 w-3" />
                  下载标准示例 CSV
                </a>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCsvFile(f);
                  }}
                />
              </div>

              {csvResult && (
                <div className="rounded-md border border-border-glow bg-bg-base/60 p-3 text-xs">
                  <div className="mb-2 grid grid-cols-3 gap-3">
                    <div>
                      <div className="text-slate-500">峰值功率</div>
                      <div className="font-mono text-base text-slate-100">
                        {csvResult.stats.peak_actual_kw.toFixed(2)} kW @ {csvResult.stats.peak_hour}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">平均辐照度</div>
                      <div className="font-mono text-base text-slate-100">
                        {csvResult.stats.avg_irradiance_wm2.toFixed(1)} W/m²
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">峰值偏差</div>
                      <div className="font-mono text-base text-slate-100">
                        {(csvResult.stats.peak_deviation * 100).toFixed(1)} %
                      </div>
                    </div>
                  </div>
                  <div className="text-slate-500">
                    共解析 {csvResult.stats.rows_count} 行 · 将叠加到功率曲线对比
                  </div>
                  <button
                    onClick={() => {
                      onApplyCsv(csvResult);
                      onClose();
                    }}
                    className="mt-3 flex items-center gap-1 rounded-md border border-accent-ai/60 bg-accent-ai/15 px-3 py-1.5 text-xs text-accent-ai hover:bg-accent-ai/25"
                  >
                    <Wand2 className="h-3 w-3" />
                    叠加到功率曲线并联合诊断
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

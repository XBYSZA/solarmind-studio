export type ApiMode = "demo" | "live";

export interface HealthResponse {
  status: "ok";
  service: string;
  mode: ApiMode;
  version: string;
}

export type ZoneLabel = "A" | "B" | "C" | "D";
export type PanelStatus = "normal" | "dust" | "hotspot";

export interface SimulationParams {
  dust_intensity: number;
  cloud_cover: number;
  ambient_temp_c: number;
  electricity_price_cny: number;
  cleaning_cost_per_zone_cny: number;
}

export const DEFAULT_SIM_PARAMS: SimulationParams = {
  dust_intensity: 28,
  cloud_cover: 15,
  ambient_temp_c: 32,
  electricity_price_cny: 0.68,
  cleaning_cost_per_zone_cny: 650,
};

export interface PanelState {
  id: string;
  zone: ZoneLabel;
  row: number;
  col: number;
  status: PanelStatus;
  dust_ratio: number;
  temperature_c: number;
  rated_kw: number;
  power_kw: number;
  pv_health_score: number;
  fault_reason: string | null;
}

export interface HourlyForecastPoint {
  hour: string;
  irradiance_wm2: number;
  ideal_kw: number;
  actual_kw: number;
  lower_ci_kw: number;
  upper_ci_kw: number;
}

export interface ZoneSummary {
  zone: ZoneLabel;
  avg_health: number;
  dust_rate_pct: number;
  hotspot_count: number;
  daily_loss_cny: number;
}

export interface StationKPI {
  total_capacity_kw: number;
  current_power_kw: number;
  pr_efficiency_pct: number;
  avg_health_score: number;
  normal_count: number;
  dust_count: number;
  hotspot_count: number;
  daily_loss_kwh: number;
  daily_loss_cny: number;
}

export interface StationSnapshot {
  params: SimulationParams;
  kpi: StationKPI;
  panels: PanelState[];
  forecast_24h: HourlyForecastPoint[];
  zone_summary: ZoneSummary[];
  timestamp: string;
}

export type AgentEventName =
  | "agent_start"
  | "tool_call"
  | "agent_thinking"
  | "agent_output"
  | "workflow_complete"
  | "error";

export type AgentId = "diagnosis" | "forecast" | "dispatch" | "report";

export interface AgentSseEvent {
  event: AgentEventName;
  agent_id: AgentId;
  agent_name: string;
  content: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface HistorySummary {
  id: string;
  created_at: string;
  mode: "demo" | "live";
  params: SimulationParams;
  kpi: StationKPI;
  summary: Record<string, { summary: string; output: Record<string, unknown> }>;
}

export interface HistoryDetail extends HistorySummary {
  report_markdown: string;
}

export interface ImageDiagnosis {
  estimated_dust_ratio: number;
  hotspot_pixel_ratio: number;
  hotspot_detected: boolean;
  visual_summary: string;
  suggested_params: SimulationParams;
  filename?: string;
}

export interface CsvUploadResult {
  rows: { hour: string; irradiance_wm2: number; actual_kw: number }[];
  stats: {
    peak_hour: string;
    peak_actual_kw: number;
    avg_irradiance_wm2: number;
    ideal_peak_kw_estimate: number;
    peak_deviation: number;
    rows_count: number;
  };
  filename?: string;
}

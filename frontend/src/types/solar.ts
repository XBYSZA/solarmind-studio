export type ApiMode = "demo" | "live";

export interface HealthResponse {
  status: "ok";
  service: string;
  mode: ApiMode;
  version: string;
}

export type PanelState = "normal" | "dust" | "hotspot";

export interface PanelTelemetry {
  id: string;
  row: number;
  col: number;
  zone: "A" | "B" | "C" | "D";
  health: number;
  state: PanelState;
  power_kw: number;
  voltage_v: number;
  current_a: number;
  temperature_c: number;
}

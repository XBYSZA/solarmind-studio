import type { SimulationParams, StationSnapshot } from "@/types/solar";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function fetchSnapshot(): Promise<StationSnapshot> {
  const res = await fetch(`${BASE}/api/station/snapshot`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /api/station/snapshot ${res.status}`);
  return (await res.json()) as StationSnapshot;
}

export async function postSimulate(
  params: SimulationParams,
): Promise<StationSnapshot> {
  const res = await fetch(`${BASE}/api/station/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`POST /api/station/simulate ${res.status}`);
  return (await res.json()) as StationSnapshot;
}

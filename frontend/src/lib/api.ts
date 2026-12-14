import type {
  AgentSseEvent,
  HistoryDetail,
  HistorySummary,
  SimulationParams,
  StationSnapshot,
} from "@/types/solar";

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

export async function postAgentsRun(
  params: SimulationParams,
  extraNote: string,
  onEvent: (evt: AgentSseEvent) => void,
): Promise<void> {
  const res = await fetch(`${BASE}/api/agents/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ params, extra_note: extraNote }),
  });
  if (!res.ok || !res.body) {
    throw new Error(`POST /api/agents/run ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // 按 SSE 帧切分（双换行）
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const rawFrame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const lines = rawFrame.split("\n");
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("data:")) dataLine += line.slice(5).trimStart();
      }
      if (!dataLine) continue;
      try {
        const evt = JSON.parse(dataLine) as AgentSseEvent;
        onEvent(evt);
      } catch {
        /* drop malformed */
      }
    }
  }
}

export async function fetchHistory(): Promise<HistorySummary[]> {
  const res = await fetch(`${BASE}/api/history`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /api/history ${res.status}`);
  const json = (await res.json()) as { items: HistorySummary[] };
  return json.items;
}

export async function fetchHistoryOne(runId: string): Promise<HistoryDetail> {
  const res = await fetch(`${BASE}/api/history/${encodeURIComponent(runId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GET /api/history/${runId} ${res.status}`);
  return (await res.json()) as HistoryDetail;
}

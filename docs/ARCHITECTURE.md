# SolarMind Studio — 架构与 API 契约

## 1. 分层架构

```
┌────────────────────────────────────────────────────────┐
│  frontend/  Next.js 15 (App Router) + TS strict        │
│  ├─ src/app/            页面与布局                     │
│  ├─ src/components/     UI / 3D / 图表 / 拓扑组件       │
│  ├─ src/types/solar.ts  统一共享类型                    │
│  └─ src/lib/api.ts      fetch/SSE 封装                  │
└──────────────────────┬─────────────────────────────────┘
                       │ HTTP JSON + SSE (EventStream)
┌──────────────────────▼─────────────────────────────────┐
│  backend/  FastAPI + Pydantic v2                       │
│  ├─ app/main.py         入口、CORS、路由挂载            │
│  ├─ app/core/config.py  环境变量、DEMO_MODE 开关       │
│  ├─ app/schemas/        全部请求/响应模型               │
│  ├─ app/services/        物理仿真 / Agent / LLM 适配     │
│  └─ app/data/           SQLite、上传文件、历史记录     │
└────────────────────────────────────────────────────────┘
```

- 前后端仅通过本文件定义的 API 契约通信。
- 前端禁止直接调用 LLM API；后端统一适配 LLM Provider。
- 后端所有响应必须经过 Pydantic v2 Schema 校验。

## 2. 运行模式切换

后端通过 `app/core/config.py` 读取 `DEMO_MODE`：
- `DEMO_MODE=true`：所有 Agent 与仿真走本地物理/规则引擎。
- `DEMO_MODE=false`：Agent 走 OpenAI 兼容 API（`OPENAI_BASE_URL` + `OPENAI_API_KEY` + `OPENAI_MODEL`）。

两种模式响应结构完全一致。

## 3. API 契约

所有接口前缀：`/api`
所有响应 JSON：`snake_case`；时间字段统一 ISO8601 UTC。

### 3.1 `GET /api/health`

健康检查。

响应 `200`：
```json
{
  "status": "ok",
  "service": "SolarMind Studio API",
  "mode": "demo",
  "version": "0.1.0"
}
```
`mode` 取值：`demo` | `live`。

### 3.2 `GET /api/station/snapshot`

返回当前场站快照：48 块组件的健康度、遥测、分区归属。

响应 `200`：
```json
{
  "station_id": "demo-station-01",
  "timestamp": "2026-12-14T08:00:00Z",
  "panels": [
    {
      "id": "A-01",
      "row": 0, "col": 0,
      "zone": "A",
      "health": 0.92,
      "state": "normal",
      "power_kw": 0.41,
      "voltage_v": 36.2,
      "current_a": 11.3,
      "temperature_c": 42.5
    }
  ]
}
```
`state` 取值：`normal` | `dust` | `hotspot`。

### 3.3 `POST /api/station/simulate`

基于 What-If 参数重算场站快照与 24h 曲线。

请求体：
```json
{
  "dust": 0.3,
  "cloud": 0.2,
  "ambient_temp_c": 25.0,
  "price_peak": 1.2,
  "price_flat": 0.7,
  "price_valley": 0.3,
  "cleaning_cost": 80.0
}
```

响应 `200`：
```json
{
  "snapshot": { "...": "与 /station/snapshot 结构一致" },
  "curve_24h": [ {"hour": 0, "power_kw": 0.0}, "...": "共 24 点" ],
  "econ": {
    "daily_loss_yuan": 23.5,
    "monthly_loss_yuan": 680.0,
    "roi_cleaning": 1.42
  }
}
```

### 3.4 `POST /api/agents/run`（SSE）

启动多 Agent 协同工作流。响应为 `text/event-stream`。

事件规范（统一结构，两种运行模式一致）：

| event | data 结构 | 说明 |
| --- | --- | --- |
| `agent_start` | `{agent: "perception", ts: "..."}` | 某 Agent 开始执行 |
| `agent_thought` | `{agent: "...", step: 1, content: "..."}` | 思考链中间步骤 |
| `agent_output` | `{agent: "...", artifact: {...}}` | 中间产物 |
| `agent_done` | `{agent: "...", summary: "..."}` | 某 Agent 完成 |
| `run_done` | `{total_events: 42, duration_ms: 1234}` | 全流程完成 |
| `error` | `{message: "..."}` | 错误 |

### 3.5 `POST /api/upload/image`

multipart/form-data：`file`（图片）、`panel_id`（可选，关联单板）。

响应 `200`：
```json
{ "image_id": "img_20261214_001", "path": "data/uploads/xxx.jpg", "panel_id": "A-01" }
```

### 3.6 `POST /api/upload/csv`

multipart/form-data：`file`（CSV 遥测）。

响应 `200`：
```json
{ "rows_imported": 144, "from": "2026-12-13T00:00:00Z", "to": "2026-12-13T23:00:00Z" }
```

### 3.7 `GET /api/history?from=...&to=...`

返回指定时间窗内的遥测历史序列。

响应 `200`：
```json
{
  "items": [
    { "ts": "2026-12-14T08:00:00Z", "panel_id": "A-01", "power_kw": 0.41, "temperature_c": 42.5 }
  ]
}
```

## 4. 错误处理

- 所有 HTTP 错误响应统一为：`{"detail": "..."}`。
- SSE 中错误通过 `error` 事件推送，不中断 EventStream。
- 校验错误统一由 Pydantic v2 抛出 422。

## 5. 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DEMO_MODE` | `true` | 演示/在线模式开关 |
| `OPENAI_API_KEY` | 空 | 在线模式必需 |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI 兼容端点 |
| `OPENAI_MODEL` | `gpt-4o-mini` | 模型名 |

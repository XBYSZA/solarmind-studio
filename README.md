# SolarMind Studio

> 面向分布式光伏电站的多 Agent 协同运维与轻量数字孪生推演平台。
> **DEMO_MODE=true 默认开启**：无需任何 API Key 即可完整体验；切换 `.env` 即可接入 OpenAI 兼容大模型。

## 项目定位

- **3D 数字孪生**：6×8 = 48 块光伏组件，A/B/C/D 分区，健康度热力映射，虚拟无人机/巡检车巡航。
- **多 Agent 协同工作流**：感知诊断 → 功率预测 → 经济调度 → 工单报告，SSE 流式思考链实时滚动。
- **What-If 赛博沙盘**：5 滑块 + 3 极端工况预设，实时联动 3D 热力、ECharts 24h 曲线、经济损失。
- **多模态上传闭环**：真实光伏板图像视觉诊断（积灰/热斑）+ 气象 CSV 实测叠加对比。
- **历史回放**：每次推演自动落库 SQLite，可一键查看 Markdown 工单并恢复当时工况。

## 系统架构

```mermaid
flowchart LR
  subgraph FE[Frontend · Next.js 16 + TS strict]
    A1[SolarStation3D · Three.js]
    A2[AgentWorkflowPanel · React Flow]
    A3[PowerForecastChart · ECharts]
    A4[WhatIfSandbox]
    A5[MultimodalUploadModal]
  end

  subgraph BE[Backend · FastAPI]
    B1[Physics Engine · 物理仿真]
    B2[Agent Orchestrator · 4-Agent SSE]
    B3[LLM Client · Live/Demo 双轨]
    B4[Multimodal Parser · Pillow + CSV]
    B5[(SQLite · analysis_runs)]
  end

  A1 -->|HTTP / SSE| B1
  A2 -->|SSE| B2
  A3 --> B1
  A5 --> B4
  B2 --> B3
  B2 --> B1
  B2 --> B5
```

## Demo / Live 双轨模式

| 模式 | 环境变量 | 行为 |
| --- | --- | --- |
| `DEMO_MODE=true`（默认） | `.env` | 高保真物理仿真 + 实时基于当前 `StationSnapshot` 动态生成推理片段，无需 API Key |
| `DEMO_MODE=false` | `.env` | 通过 `OPENAI_BASE_URL` + `OPENAI_API_KEY` + `OPENAI_MODEL` 流式调用 OpenAI 兼容大模型 |

两种模式对外暴露**完全一致**的 SSE 事件格式与 Schema。Live 异常自动平滑降级到 Demo。

## 10 分钟极速复现指南

> **评委零配置**：脚本自动探测 Python（≥3.10）、自动建 `.venv`、自动复制 `.env`、自动 `npm install`。

### Windows 一键启动

```powershell
cd <your-clone-dir>
powershell -ExecutionPolicy Bypass -File .\start_demo.ps1
# 端口被旧进程占用时：
powershell -ExecutionPolicy Bypass -File .\start_demo.ps1 -ForceRestart
# 指定自定义 Python：
powershell -ExecutionPolicy Bypass -File .\start_demo.ps1 -PythonPath "C:\Python311\python.exe"
```

### macOS / Linux 一键启动

```bash
cd <your-clone-dir>
bash ./start_demo.sh
# 强制重启占用 8000/3000 的旧进程：
bash ./start_demo.sh --force-restart
# 自定义 Python：
SOLARMIND_PYTHON=/usr/bin/python3 bash ./start_demo.sh
```

### 脚本自动完成的事

1. 检测可用 Python（参数 `-PythonPath` / `SOLARMIND_PYTHON` 环境变量 → `backend/.venv` → `py -3` → `python`，要求 ≥3.10）。
2. 若所选 Python 缺少 FastAPI/Pydantic/SSE/PIL 依赖，自动创建 `backend/.venv` 并安装 `backend/requirements.txt`。
3. 若根目录无 `.env`，自动从 `.env.example` 复制（默认 `DEMO_MODE=true`）。
4. 若 `frontend/node_modules` 缺失，自动执行 `npm install`。
5. 拉起后端 `http://127.0.0.1:8000` 与前端 `http://localhost:3000`。

### 访问

- 前端控制台：<http://localhost:3000>
- 后端健康检查：<http://127.0.0.1:8000/api/health>

## 功能演示路线（Demo Script）

1. **首屏**：观察顶部状态徽章 `DEMO MODE` 绿灯亮起，KPI 带 7 项指标全部渲染。
2. **3D 视口**：鼠标拖拽旋转 / 滚轮缩放，点击任意单板查看遥测卡；切换「启动巡检动画」观察无人机蛇形巡航与地面巡检车。
3. **What-If 沙盘**：拖动「沙尘强度」到 80%、「环境温度」到 45°C，观察 3D 阵列变黄、KPI 经济损失上升、ECharts 曲线下压；或点击「沙尘暴侵袭」一键预设。
4. **多 Agent 推演**：点击右侧「启动多 Agent 联合诊断」，观察 React Flow 节点依次由灰 → 蓝色脉冲 → 翠绿勾选；思考链面板流式滚动，结束后点亮「工单」按钮查看 Markdown 工单。
5. **多模态导入**：点击顶栏「数据/图像导入」→「一键加载示例：红外热斑板」→「应用到场站并联合诊断」，观察 3D 视口红色热斑同步高亮；切到 CSV Tab，下载示例 CSV 后上传，观察 ECharts 叠加紫色实测曲线。
6. **历史回放**：点击顶栏「历史工单」→ 任意记录「恢复工况」即可一键回溯当时推演状态。

## 目录速览

```
solarmind-studio/
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI 入口 + CORS + lifespan init_db
│   │   ├── core/config.py        # pydantic-settings 双轨配置
│   │   ├── models/schemas.py    # 全部 Pydantic v2 契约
│   │   ├── services/
│   │   │   ├── physics_engine.py       # 48 板确定性物理仿真
│   │   │   ├── agent_orchestrator.py  # 4-Agent SSE 编排
│   │   │   ├── llm_client.py          # Live/Demo 双轨推理
│   │   │   └── multimodal_parser.py   # 图像特征 + CSV 校验
│   │   ├── api/
│   │   │   ├── station.py        # /api/station/snapshot|simulate
│   │   │   ├── agents.py         # /api/agents/run SSE + /api/history
│   │   │   └── upload.py         # /api/upload/image|csv|sample-*
│   │   └── db/database.py       # 标准库 sqlite3
│   └── tests/                   # 17 个 unittest
├── frontend/
│   └── src/
│       ├── app/page.tsx          # 主控制台
│       ├── components/          # 3D / ECharts / React Flow / Modals
│       ├── lib/api.ts            # fetch + SSE ReadableStream
│       └── types/solar.ts        # 统一类型源
├── docs/{PRD,ARCHITECTURE}.md
├── .trae/rules/project_rules.md
├── vibe-logs/                    # 演进日志
├── start_demo.ps1                # Windows 一键启动
└── .env.example
```

## vibe-logs 演进日志索引

详见 [vibe-logs/README.md](./vibe-logs/README.md)。

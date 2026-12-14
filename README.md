# SolarMind Studio

> 面向分布式光伏电站的多 Agent 协同运维与轻量数字孪生推演平台。

## 项目概述

SolarMind Studio 提供四类核心能力：

- **3D 数字孪生**：6×8 共 48 块光伏组件，按 A/B/C/D 分区展示健康度热力映射，叠加虚拟无人机与地面巡检车巡航动画。
- **多 Agent 协同工作流**：感知诊断 → 功率预测 → 经济调度 → 工单报告，通过 SSE 推送各 Agent 的流式推理过程。
- **What-If 参数推演面板**：五个工况滑块（沙尘强度、云层遮挡、环境温度、分时电价、清洗成本）联动 3D 热力图、ECharts 24h 功率曲线与经济损失估算。
- **多模态数据导入**：支持光伏板图像视觉诊断（积灰占比 / 热斑检出）与气象功率 CSV 实测曲线叠加。

每次 Agent 推演结果会持久化到 SQLite，可在历史工单列表中回看 Markdown 报告并恢复当时的工况参数。

## 系统架构

```mermaid
flowchart LR
  subgraph FE[Frontend · Next.js 16 + TypeScript strict]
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

## 运行模式

后端支持两种运行模式，通过 `.env` 中的 `DEMO_MODE` 切换，两种模式对外暴露完全一致的 SSE 事件格式与 Schema。

| 模式 | 环境变量 | 行为 |
| --- | --- | --- |
| 演示模式（默认） | `DEMO_MODE=true` | 基于高保真物理仿真引擎生成推理过程，无需 API Key |
| 在线模式 | `DEMO_MODE=false` | 通过 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`OPENAI_MODEL` 调用 OpenAI 兼容接口 |

在线模式调用异常时自动降级到演示模式，不中断当前流。

## 环境要求

- Python ≥ 3.10
- Node.js ≥ 18
- 操作系统：Windows / macOS / Linux

## 快速开始（Quick Start）

### Windows

```powershell
cd <project-root>
powershell -ExecutionPolicy Bypass -File .\start_demo.ps1
```

端口被占用时追加 `-ForceRestart`；指定自定义 Python 解释器时使用 `-PythonPath "C:\Python311\python.exe"`。

### macOS / Linux

```bash
cd <project-root>
bash ./start_demo.sh
```

端口被占用时追加 `--force-restart`；通过环境变量 `SOLARMIND_PYTHON=/usr/bin/python3` 指定自定义解释器。

### 启动脚本执行流程

1. 按优先级探测可用 Python 解释器：`-PythonPath` / `SOLARMIND_PYTHON` → `backend/.venv` → `py -3` / `python3` → `python`，要求版本 ≥ 3.10。
2. 若选定的 Python 缺少 FastAPI、Pydantic、SSE 或 Pillow 依赖，自动创建 `backend/.venv` 并安装 `backend/requirements.txt`。
3. 若项目根目录不存在 `.env`，从 `.env.example` 复制一份（默认 `DEMO_MODE=true`）。
4. 若 `frontend/node_modules` 不存在，执行 `npm install`。
5. 启动后端服务（端口 8000）与前端开发服务器（端口 3000）。

### 服务访问地址

- 前端控制台：<http://localhost:3000>
- 后端健康检查：<http://127.0.0.1:8000/api/health>

## 核心功能使用说明

1. **首屏 KPI**：顶部状态栏显示后端运行模式（DEMO / LIVE）与版本号；KPI 带展示总装机容量、实时功率、PR 效率、平均健康度、异常组件统计与日经济损失。
2. **3D 视口**：鼠标拖拽旋转视角，滚轮缩放；点击任意组件可在角落查看该组件的遥测卡片。视口右上角按钮可切换巡检动画与视角复位。
3. **What-If 参数推演**：在底部面板拖动滑块，120ms 防抖后自动调用 `POST /api/station/simulate`，同步刷新 3D 热力、KPI 与 24h 功率曲线；面板提供「晴空标准」「沙尘暴侵袭」「高温热斑高发」三个预设。
4. **多 Agent 协同推演**：在右侧面板点击「启动多 Agent 联合诊断」，React Flow 拓扑图按执行顺序切换节点状态（待命 → 运行中 → 完成），下方面板实时滚动各 Agent 的流式思考文本与工具调用记录。推演完成后可打开运维工单弹窗，复制或下载 Markdown 文件。
5. **多模态数据导入**：顶栏「数据/图像导入」按钮打开弹窗，分别支持图片视觉诊断与 CSV 气象功率数据导入；内置示例图片与示例 CSV 可供测试。
6. **历史工单**：顶栏「历史工单」按钮打开抽屉列表，可查看任意一次推演的完整 Markdown 报告，或按当时的工况参数恢复场站状态。

## 目录结构

```
solarmind-studio/
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI 入口 + CORS + lifespan init_db
│   │   ├── core/config.py        # pydantic-settings 运行模式配置
│   │   ├── models/schemas.py     # Pydantic v2 请求/响应模型
│   │   ├── services/
│   │   │   ├── physics_engine.py       # 48 板确定性物理仿真
│   │   │   ├── agent_orchestrator.py   # 4-Agent SSE 编排
│   │   │   ├── llm_client.py           # Live/Demo 双轨推理
│   │   │   └── multimodal_parser.py    # 图像特征提取 + CSV 校验
│   │   ├── api/
│   │   │   ├── station.py        # /api/station/snapshot | /simulate
│   │   │   ├── agents.py         # /api/agents/run (SSE) | /api/history
│   │   │   └── upload.py         # /api/upload/image | /csv | sample-*
│   │   └── db/database.py        # sqlite3 持久化
│   └── tests/                    # unittest 测试
├── frontend/
│   └── src/
│       ├── app/page.tsx          # 主控制台
│       ├── components/           # 3D 视口 / ECharts / React Flow / 弹窗
│       ├── lib/api.ts            # fetch 封装 + SSE ReadableStream 解析
│       └── types/solar.ts        # 统一 TypeScript 类型源
├── docs/                         # PRD.md / ARCHITECTURE.md
├── .trae/rules/project_rules.md  # 工程约束规范
├── vibe-logs/                    # 开发演进日志
├── start_demo.ps1                # Windows 启动脚本
├── start_demo.sh                 # macOS / Linux 启动脚本
└── .env.example
```

## 演进日志

详见 [vibe-logs/README.md](./vibe-logs/README.md)。

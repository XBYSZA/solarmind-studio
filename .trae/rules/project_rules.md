# SolarMind Studio — 全局工程约束规范（Project Rules）

本文件为 SolarMind Studio 项目的最高优先级工程约束。任何后续阶段的代码与文档都必须遵守以下规则。

## 1. 技术栈

### 1.1 前端（frontend/）
- 框架：Next.js 15（App Router）
- 语言：TypeScript（`strict: true`）
- 样式：Tailwind CSS
- 3D：Three.js（@react-three/fiber、@react-three/drei）
- 图表：ECharts
- 流程拓扑：React Flow（@xyflow/react）
- 图标：Lucide Icons（lucide-react）

### 1.2 后端（backend/）
- 语言：Python 3.11+
- 框架：FastAPI
- 数据校验：Pydantic v2
- 数据库：SQLite
- 流式通信：SSE（sse-starlette）

## 2. 架构红线

1. **严格前后端解耦**：前端与后端通过 HTTP/SSE 契约通信，禁止跨目录引用代码。
2. **前端严禁直接调用大模型 API**：所有 LLM 调用、提示词拼接、物理计算与业务规则必须落在后端。
3. **前端严禁直接编写业务物理计算**：功率、衰减、热斑、经济损失等计算统一由后端完成，前端只做渲染。
4. **后端统一 Pydantic v2 Schema**：所有请求/响应模型在 `app/schemas/` 下定义，禁止使用裸 dict 出接口。
5. **前端统一类型源**：所有共享 TypeScript 类型集中在 `frontend/src/types/solar.ts` 维护，组件内禁止重复定义。

## 3. 双轨运行模式（DEMO_MODE）

后端必须原生支持两种运行模式，且两者**共用完全一致的 SSE 事件格式与响应 Schema**：

| 模式 | 环境变量 | 行为 |
| --- | --- | --- |
| 演示模式 | `DEMO_MODE=true`（默认） | 高保真物理仿真 + 流式模拟思考链；无需任何 API Key 即可完整运行 |
| 在线模式 | `DEMO_MODE=false` | 通过 OpenAI 兼容大模型 API 提供真实 Agent 推理 |

约束：
- 切换 `DEMO_MODE` 不允许改变任何 API 路径、字段名或事件名。
- 演示模式的思考链事件必须与在线模式在结构上一一对应。

## 4. 安全红线

- **严禁硬编码任何 API Key**。所有密钥通过 `.env` 注入。
- 仓库必须维护 `.env.example`，仅占位，不含真实密钥。
- `.env` 必须被 `.gitignore` 排除。
- 后端读取密钥统一走 `app/core/config.py`（pydantic-settings），禁止在业务代码中直接 `os.getenv`。

## 5. 视觉规范（深色工业科技风）

| 用途 | 颜色 |
| --- | --- |
| 主背景 | `#070B14` |
| 卡片背景 | `#0F172A` |
| 边框 | `rgba(56,189,248,0.18)` |
| 正常状态 | `#10B981` |
| 积灰警告 | `#F59E0B` |
| 热斑/故障 | `#EF4444` |
| AI 高亮 | `#38BDF8` |

UI 约束：所有卡片圆角、描边、发光强度保持一致；禁止出现浅色主题元素混用。

## 6. 提交规范

- 严格按 Stage 分步提交，未完成验收前不进入下一阶段。
- Commit message 遵循 Conventional Commits（`feat:` / `fix:` / `docs:` / `chore:`）。
- 禁止执行 `git push`、`git reset`、`git clean` 等高危操作。

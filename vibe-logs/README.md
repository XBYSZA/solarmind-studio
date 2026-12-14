# SolarMind Studio · Vibe Logs 演进日志索引

按 Stage 顺序沉淀每阶段的对话记录、决策点、踩坑与验收证据。
请把对应编号的 `.md` 对话回放文件放到本目录下，与下表对齐。

| 编号 | Stage | Commit | 标题 | 记录文件 |
| --- | --- | --- | --- | --- |
| 01 | Stage 1A+1B | `ee171a2` / `ce1b096` | Spec 驱动基建 + 前后端脚手架与健康检查 | `01-stage1-scaffold.md` |
| 02 | Stage 2A+2B | `819d32a` / `cbf1489` | 光伏物理仿真引擎 + 3D 数字孪生 + ECharts + What-If 沙盘 | `02-stage2-physics-twin.md` |
| 03 | Stage 3A+3B | `1596c2d` / `27e3cd1` | 4-Agent SSE 编排 + 双轨 LLM + SQLite 历史 + React Flow 看板 | `03-stage3-multiagent.md` |
| 04 | Stage 4A+4B | `e74fe89` / `9608065` | 多模态上传闭环（图像视觉诊断 + CSV 叠加） + 启动脚本 | `04-stage4-multimodal.md` |
| 05 | 预留 | — | 后续扩展（真实场站数据接入 / 运维工单导出 PDF 等） | `05-stage5-future.md` |

## 模板约定

每条 Vibe Log 建议包含以下小节，方便后续复盘：

1. **目标**：本阶段要交付什么
2. **关键决策**：技术选型 / 架构取舍 / 红线遵循
3. **踩坑与修复**：错误信息 → 根因 → 修复方案
4. **验证证据**：测试输出 / 接口返回 / 截图索引
5. **遗留事项**：进入下一阶段前需要关注的风险点

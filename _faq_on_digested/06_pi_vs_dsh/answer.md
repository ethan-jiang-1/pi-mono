<!-- snapshot -->
> **冻结快照**：本专题（`06_pi_vs_dsh/`）是 `pi-mono v0.85.1`（`d981de122`）对比 `DSH 0.1.x` 的时点对照研究，核心框架对比结论保留当时的历史快照；Pi 侧后续关键变化汇总于下方《截至 `v1.11.0` 基线的 Pi 侧关键演进说明》。

# 总论：一句话判断 + 适用场景

> 本文件是 `06_pi_vs_dsh/` 的收束。要完整论证回 [01_common.md](01_common.md)–[05_out_of_box.md](05_out_of_box.md)。

Pi 和 DSH 常被同时评价为“很灵活”，但把两边放在一起看会发现：直接争论“谁更灵活”其实是在拿同一把尺子量两种不同的复杂度预算。真正的分水岭在于**能力以什么形态存在**，以及**由谁决定扩展的资格**。

![Pi vs DSH 快照对比轴：可扩展性 vs 可组合性](figures/pi-vs-dsh-axes.svg)

## 核心判断与边界（快照基线）

- **可扩展性 vs 可组合性**：Pi 押稳定核心 loop + 少而深的扩展口（可替换单元）；DSH 押无特权组合内核 + 五原语（运行时可装卸的节点）。
- **共享前提是插件一等公民**：两边分歧只在“谁决定扩展资格”——Pi 由稳定 loop 决定，DSH 由组合内核决定。
- **开箱体验差在默认 outfit，不是上限**：DSH 默认 `standard preset` 整队挂载（组合面宽），Pi 默认裸 loop + 4 工具（core-minimal 落在配置层）。
- **时效边界（重要）**：上图与下文对照主体为 `v0.85.1` vs `DSH 0.1.x` 冻结快照；Pi 侧后续变化（如已内置 MCP）见文末演进说明，DSH 侧未重审。

---

## 深水区：完整论证、适用场景与演进注

## 一句话判断

**"哪一个更灵活"是伪命题——它俩是同一个问题（能力以什么形态存在）的两个极端答案：**

- **pi 的答案**："灵活 = 能力强而稳定"。核心稳定，扩展口少而深，把"能力"当作可长出去的可替换单元（lego）。它的灵活是**可扩展性**。
- **DSH 的答案**："灵活 = 运行时本身可组合"。无特权核心，把"能力"当作树上的节点，可装卸、隔离、交换（积木厂）。它的灵活是**可组合性**。

两者都承认这是个取舍，不是免费午餐：

- pi 消化材料 `harness/01-Architecture/1.2`：押"深可扩展 + 低认知成本"（判断四的结论），代价是快照期的"生态锁定（无 MCP/ACP）+ 单点大接口"（判断三记账的代价；其中"无 MCP"已自 `v1.0.0` 起演进为内置 MCP 客户端，见下文演进说明）。
- DSH 消化材料 `harness-idea/07`：**"如果你的主要复杂度是组合关系，dsh 的形状值得学；如果只想要清晰的 loop + 扩展 API，先学它的外置纪律，不必搬它的运行时做法。"**
- 而 pi 恰好属于后者——单态、清晰 loop、扩展口。

## 适用场景

| 场景 | 选谁 | 理由 |
|---|---|---|
| IDE 插件、嵌入别的 app、库里嵌 agent（library-first） | **pi** | `createAgentSession()` 进程内 SDK；一条扩展口；默认能力开箱可用 |
| 单一产品内环 + 扩展 API | **pi** | 组合压力小，DSH 的运行时复杂度不划算 |
| 多宿主（CLI/Web/ACP/JSON-RPC 复用同一 runtime spine） | **DSH** | 一个 spine 起多棵树，profile per surface |
| 多 provider、会话级隔离、运行时装卸、第三方生态 | **DSH** | 组合压力大到值得付学习成本与复杂度税 |
| 想"机器可检查"的参与契约（门禁/负例测试/不变量） | **DSH** | visible ⟺ logged、dump-config、生成目录 |
| 想要一个安静稳定的内核 + 熟人生态自用扩展 | **pi** | core-minimal 纪律 + 护栏写在 host |

> 补充（[05_out_of_box.md](05_out_of_box.md)）：上表比的是"选谁"。若只看"开箱能不能直接写代码"：DSH 赢在**默认组合宽**（standard preset 整队挂载，paved road 落到配置层），pi 的开箱是裸 loop + 4 工具（core-minimal 落到配置层，配置要自己拼）。这是默认 outfit 的差异，不是运行时能力差异——`sdk-minimal` profile 的 DSH 同样"没配置好"，拼齐 examples 的 pi 同样不话唠。

## 挖到底的那句话

> **两个 harness 都认为"扩展（插件）是参与的一等公民，不是附加功能"；分歧只在"谁扩、扩在哪"。pi 让核心（稳定 loop）决定扩展的资格；DSH 让组合内核（五原语为基础，Loader 由 `boot()` 安装）决定扩展的资格。**
> 这是认真读了两边消化材料后最推不翻的一点：它们共享同一条河的两岸，只是渡法不同。

## 截至 `v1.11.0` 基线的 Pi 侧关键演进说明

> 以下仅记录自 `v0.85.1` 快照以来影响对照结论的 Pi 侧事实变化，DSH 侧未重审（仍停留在 `0.1.x` 快照）。
>
> - **内置 MCP（自 `v1.0.0` 起）**：官方新增 `@earendil-works/pi-mcp` 与内置扩展 `builtin:mcp`，原生支持 stdio / Streamable HTTP、`mcp.json`、`/mcp`、`pi mcp`、`--no-mcp` 及 MCP `2026-07-28` 无状态修订。原快照中“Pi 无 MCP/ACP”的边界已改为“内置 MCP 客户端，ACP 仍缺席”；消费外部工具生态上与 DSH 同向，详见 [2.2_no_interop_protocol.md](../../_digested/harness/02-Boundaries/2.2_no_interop_protocol.md)。
> - **扩展面与示例规模**：`ExtensionAPI` 的 `on()` 事件重载由快照期的 33 个演进至 **41** 个（新增 `project_trust`、`context_with_system`、`cache_warming_decision`、`mcp_servers_change`、`agent_before_settle`/`agent_settled` 等）；`packages/coding-agent/examples/extensions/` 含 **78** 个示例扩展。
> - **连接层删除与 Chord v2**：`v1.2.0` 删除了 `v0.85.x` 圈起的实验性连接层（`packages/protocol` / `packages/client` / `packages/server`）以及 `pi-agent-core` 内半成品 `AgentHarness`（由 `packages/durable` 承接）；`@earendil-works/chord` 演进为 Chord v2（27 个代码子路径导出、store schema `v4`、link protocol `v5`），由 `packages/durable`、`packages/env`、`apps/p2` 与 `apps/roam`（原开发名 `p4`，已发布为 `@earendil-works/pi-roam`）共同消费。
> - **系统提示词 XML 分节与 `<model>` 节**：`buildSystemPrompt()` 采用 XML 分节渲染并包含 `<model>` 分节（随模型切换更新）；扩展在 `before_agent_start` 中优先通过 `event.systemPromptOptions` 做分节增量修改以保持前缀缓存。

## 交叉一课（DSH 可迁移给 pi 的）

DSH 的 `harness-idea/07`（L129）给了一条可迁移给 pi 的判据：**"如果只想要一个清晰的 loop + 扩展 API，先学它的外置纪律，不必搬它的运行时做法。"** pi 的静态层已经部分走在这条路上（docs 随包、README 自述入口），但还缺：机器检查（verify links / doc budgets）、运行时自省工具。若要补强 pi 的"harness 化"，这三个点是最短路径。

## 引用

- pi 侧：`_digested/harness/01-Architecture/1.1-1.4`、`harness/02-Boundaries/`、`extensions/01-Core/1.2`（基线 `v0.85.1` / `d981de122`）
- DSH 侧：`/Users/bowhead/deepseek-harness/_digested/harness-idea/07-boundaries-costs-fit.md`（基线 `0.1.1-rc.1` / `528c682e…`）、`harness-idea/00-map.md`
# 04-Harness：内部接线层

## 先说最容易混的一件事

很多人打开 `04-Harness` 会以为它是同一套运行时的不同子模块，或者把它和 `integration/` 混为一谈。其实这里藏着两条**彼此零耦合的并列实现路径**：应用层用 `AgentSession` 把 skills、system prompt、extensions 和内置工具装配进内存 `Agent` 循环；持久层用 `packages/durable` 的 `Harness` 把每轮生成、工具调用与压缩直接建模为可跨重启恢复的任务。

![04-Harness 内部接线总览](figures/harness-wiring-overview.svg)

## 三条核心边界

- **`04-Harness` 管能力如何进入循环，`integration/` 管外部宿主如何嵌入产品**：前者面对 `AgentSession` / `ExtensionRunner` / `TaskScheduler`，后者面对 SDK / RPC / web-ui / CLI。
- **`coding-agent` 线与 `durable` 线互不依赖**：`AgentSession` 不引用 `packages/durable`，`Harness` 也不依赖 `packages/agent` 的内存 `Agent` 类。
- **读本目录先看装配主线，再按需下钻工具或持久层**：4.2–4.6 讲应用层接线与内置工具，4.1 与 4.7 讲持久运行时 `Harness` 与可移植 `./tools` + `ExecutionEnv`。

---

## 深水区：目录范围、阅读顺序与两层架构

### 这个目录在看什么

`Agent`（`packages/agent`）只做裸的 LLM 对话循环：收消息、调 LLM、执行 tool calls、产生事件，不理解 session、skills、extension 事件系统或持久任务恢复。

本目录研究的是 **`Agent` 之上的内部接线层与持久运行时**：能力（skills、tools、system prompt、extensions、bash/edit/write 与 durable tools）如何被装配进对话循环，以及持久化任务运行时如何承载跨重启的会话与工具执行。

### 和 `integration/` 的区别

| 维度 | `04-Harness`（内部接线） | `integration/`（外部接线） |
|---|---|---|
| 研究什么 | 能力如何**进入** agent loop，以及持久 harness 如何编排任务 | 外部产品如何**嵌入** pi-mono |
| 关键角色 | `packages/coding-agent` 的 `AgentSession`、`ExtensionRunner`、Skills、System Prompt、内置工具；以及 `packages/durable` 的 `Harness`、`TaskScheduler`、`./tools` 与 `ExecutionEnv` | SDK、RPC、web-ui、CLI |
| 谁在用 | pi-mono 自身的 TUI、RPC、print mode，以及基于 `packages/durable` 的宿主应用（如 `apps/p2`、`apps/roam`） | 外部产品（IDE、Web App、Bot） |
| 典型问题 | "system prompt 怎么拼出来的" / "durable tool 怎么 suspend 与恢复" | "我怎么在自己的 App 里调 `session.prompt()`" |
| 源码位置 | `packages/coding-agent/src/core/`、`packages/durable/src/{harness,tools,env}/` | `packages/coding-agent/src/modes/`、`packages/coding-agent/src/core/sdk.ts` |

打个比方：`04-Harness` 研究的是发动机的进气、点火、供油与持久调度系统；`integration/` 研究的是怎么把整套引擎接入外部宿主。

### 阅读顺序

| 你想知道什么 | 读哪篇 |
|---|---|
| `packages/durable` Harness 如何编排持久会话与可挂起任务 | [`4.1_AgentHarness.md`](4.1_AgentHarness.md) |
| Skills 怎么被发现、加载、校验并注入 prompt | [`4.2_Skills.md`](4.2_Skills.md) |
| System prompt 的 XML 分段构建、`<model>` 注入与 diff 机制 | [`4.3_System_Prompt.md`](4.3_System_Prompt.md) |
| Extension 的加载与事件分发 | [`4.4_Extension_Runner.md`](4.4_Extension_Runner.md) |
| bash 工具的实现（进程、流、取消、截断） | [`4.5_Tool_Bash.md`](4.5_Tool_Bash.md) |
| edit/write 工具和文件突变队列 | [`4.6_Tool_Edit_Write.md`](4.6_Tool_Edit_Write.md) |
| `packages/durable` 工具包（`./tools`）与 `ExecutionEnv`（`./env`） | [`4.7_Harness_Tools.md`](4.7_Harness_Tools.md) |

### 两层架构总览

基线 v1.10.0 的内部接线与运行时拆分为两条清晰的并列实现路径，各自服务不同宿主：

```
应用层产品路径（CLI / TUI / RPC / SDK）：
  packages/agent (Agent 裸循环)
    → packages/coding-agent (AgentSession + ExtensionRunner + SessionManager + skills/system-prompt + 8 内置工具)
    → modes / SDK

独立持久运行时路径（跨重启宿主 / apps/p2 / apps/roam / packages/env）：
  packages/durable (Session + Harness + TaskScheduler + Generation/Tool/Compaction 任务)
    → packages/durable/src/tools (./tools) + packages/durable/src/env (ExecutionEnv)
    → 5 种 Storage 后端（memory / indexeddb / jsonl / sqlite / store）
```

- `packages/coding-agent` 的 `AgentSession` 直接驱动 `packages/agent` 的 `Agent`，不依赖 `packages/durable`；面向单进程交互式/无头会话与扩展生态。
- `packages/durable` 的 `Harness` 继承自 `SessionImpl`，不依赖 `packages/agent` 的内存 `Agent` 类，直接将每轮生成、工具调用与压缩建模为持久化任务，支持崩溃恢复、可挂起工具（`ToolPark`/Signals/Gates）与多客户端状态观察。

### 源码锚点

- Durable Harness 与调度：`packages/durable/src/harness/`（26 文件：`harness.ts`、`scheduler.ts`、`generation.ts`、`tool.ts`、`compaction.ts`、`parks.ts`、`namespaces.ts` 等）
- Durable Tools 与 ExecutionEnv：`packages/durable/src/tools/`（11 文件）、`packages/durable/src/env/`（5 文件）
- Skills 加载与格式化：`packages/coding-agent/src/core/skills.ts`
- System prompt 构建与 diff：`packages/coding-agent/src/core/system-prompt.ts`
- Extension loader 与 runner：`packages/coding-agent/src/core/extensions/loader.ts`、`packages/coding-agent/src/core/extensions/runner.ts`
- Bash 工具与执行器：`packages/coding-agent/src/core/tools/bash.ts`、`packages/coding-agent/src/core/bash-executor.ts`、`packages/coding-agent/src/core/tools/output-accumulator.ts`
- Edit / Write 工具与文件突变队列：`packages/coding-agent/src/core/tools/edit.ts`、`packages/coding-agent/src/core/tools/write.ts`、`packages/coding-agent/src/core/tools/file-mutation-queue.ts`

---

## 版本史

<!-- archive -->
- **v0.75.3 → v0.86.1**：早期曾在 `packages/agent/src/harness/` 下构建过泛型 `AgentHarness`、去泛型 `AgentLane` stub 骨架以及 WP00–WP09 durable drive 运行时，并一度存在 `packages/agent/src/harness/{skills,system-prompt,tools/*}.ts`。
- **v1.0.0**：`packages/agent/src/harness/` 整体从 `packages/agent` 删除，`packages/agent` 回归 6 文件纯循环核；持久运行时沉淀为独立包 `packages/durable`，应用层能力接线统一归属 `packages/coding-agent/src/core/`。
- **v1.2.0 → v1.10.0**：`packages/coding-agent` 移除早年实验线，彻底与 `packages/durable` 解耦；`packages/durable` 演进为 `apps/p2`、`apps/p4`、`packages/env` 的持久引擎，新增 `ToolPark`/Signals/Gates、`StoreStorage`、`readOnly` 模式、`./tools` 与增强版 `ExecutionEnv`。
<!-- /archive -->

> 关于本目录标题里的 "harness"：它指代内部能力接线层（扩展/Skill/工具/Prompt 如何进入对话循环）以及 `packages/durable` 的 `Harness` 运行时，请结合上下文区分应用层 `AgentSession` 与持久层 `Harness`。

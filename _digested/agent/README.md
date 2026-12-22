# pi-mono Agent 架构手册

> **v1.11.0 导读**：本目录聚焦 pi-mono 的 Agent 体系，当前分为三层职责：
> - **`packages/agent`（`@earendil-works/pi-agent-core`）**：6 个源文件的纯运行时内核（`agent.ts`、`agent-loop.ts`、`proxy.ts`、`stream-fn.ts`、`types.ts`、`index.ts`），不含会话存储、harness 或内置工具。
> - **`packages/coding-agent`（`@earendil-works/pi-coding-agent`）**：应用层封装，提供 `AgentSession`、JSONL 树形会话 `SessionManager`、41 事件扩展系统（`ExtensionRunner`）、`skills.ts`、`system-prompt.ts`、8 个内置工具及内置扩展（`codemode`、`llama`、`mcp`、`tool-search`）。
> - **`packages/durable`（`@earendil-works/pi-durable`）**：独立实验性持久运行时，提供 durable `Harness`、`Session`（7 文件，5 种存储后端、SQLite schema v3）、`./tools`（11 文件）与 `./env`（`ExecutionEnv`）。
>
> 配套基础设施（`packages/ai` 的 API / Auth 层、`packages/telemetry` 的遥测层）收录在 [05-Infra](./05-Infra/README.md)。历史同步记录见文末 [版本史](#版本史)。

## 阅读路径

1. 先读 [01-Anatomy](./01-Anatomy/README.md) — 静态结构
2. 再读 [02-Runtime](./02-Runtime/README.md) — 运行时循环和 pipeline
3. 然后读 [03-Memory](./03-Memory/README.md) — 内存管理和 compaction
4. 再读 [04-Harness](./04-Harness/README.md) — 工具执行和 harness 基础设施
5. 最后读 [05-Infra](./05-Infra/README.md) — AI API、Auth 与 Telemetry 基础设施
6. 深入源码时以每篇文章的"源码锚点"为入口

## 章节导航

- [01-Anatomy](./01-Anatomy/README.md): 静态结构、消息模型、工具注册、扩展系统
  - [1.1_Agent_Info.md](./01-Anatomy/1.1_Agent_Info.md): Agent 身份、配置与生命周期
  - [1.2_Message_Graph.md](./01-Anatomy/1.2_Message_Graph.md): 消息类型系统与 LLM 转换桥
  - [1.3_Tool_Registry.md](./01-Anatomy/1.3_Tool_Registry.md): 三层工具系统、exposure 与 pending namespaces
  - [1.4_Extension_System.md](./01-Anatomy/1.4_Extension_System.md): 扩展生命周期、41 事件扇出与能力注入
- [02-Runtime](./02-Runtime/README.md): Agent 运行时循环、pipeline、queue、cancellation
  - [2.1_The_Loop.md](./02-Runtime/2.1_The_Loop.md): 双层循环驱动模型
  - [2.2_Processor.md](./02-Runtime/2.2_Processor.md): 消息流的处理管线
  - [2.3_LLM_Bridge.md](./02-Runtime/2.3_LLM_Bridge.md): 多 Provider 统一流式桥接
  - [2.4_Retry_Scheduler.md](./02-Runtime/2.4_Retry_Scheduler.md): 双层重试调度
  - [2.5_Session_Service.md](./02-Runtime/2.5_Session_Service.md): 会话的树形状态模型与持久会话分界
  - [2.6_Queue_Modes.md](./02-Runtime/2.6_Queue_Modes.md): 双队列并发控制
  - [2.7_Cancellation.md](./02-Runtime/2.7_Cancellation.md): 运行中的取消与信号传播
- [03-Memory](./03-Memory/README.md): Compaction、token 估算、session tree、durable session
  - [3.1_Compaction.md](./03-Memory/3.1_Compaction.md): 上下文的自动压缩
  - [3.2_Branch_Summary.md](./03-Memory/3.2_Branch_Summary.md): 分支导航的记忆桥梁
  - [3.3_Token_Estimation.md](./03-Memory/3.3_Token_Estimation.md): 双层估算策略
  - [3.4_Session_Tree.md](./03-Memory/3.4_Session_Tree.md): 以树形结构承载记忆
  - [3.5_Session_v4.md](./03-Memory/3.5_Session_v4.md): `packages/durable` 持久会话存储（7 文件、5 存储后端、SQLite schema v3）
- [04-Harness](./04-Harness/README.md): Durable Harness、Skills、System Prompt、Extension Runner、Bash/Edit/Write 与 Durable Tools
  - [4.1_AgentHarness.md](./04-Harness/4.1_AgentHarness.md): `packages/durable` Harness 与调度器架构
  - [4.2_Skills.md](./04-Harness/4.2_Skills.md): 从文件到 prompt 的能力注入机制（`coding-agent/src/core/skills.ts`）
  - [4.3_System_Prompt.md](./04-Harness/4.3_System_Prompt.md): XML 分段 system prompt、`<model>` 感知与 diff 机制
  - [4.4_Extension_Runner.md](./04-Harness/4.4_Extension_Runner.md): 扩展模块的加载与事件分发
  - [4.5_Tool_Bash.md](./04-Harness/4.5_Tool_Bash.md): 最复杂的内置工具 Bash
  - [4.6_Tool_Edit_Write.md](./04-Harness/4.6_Tool_Edit_Write.md): 文件修改的安全机制 Edit & Write
  - [4.7_Harness_Tools.md](./04-Harness/4.7_Harness_Tools.md): `packages/durable` 工具包（`./tools`）与 `ExecutionEnv`（`./env`）
- [05-Infra](./05-Infra/README.md): AI、Telemetry、TUI 与现代 CLI 基础设施层
  - [5.1_AI_API_Layer.md](./05-Infra/5.1_AI_API_Layer.md): wire-protocol streaming、lazy loading、catalog 与 cache warming
  - [5.2_AI_Auth_Subsystem.md](./05-Infra/5.2_AI_Auth_Subsystem.md): credential 生命周期与 10 路 provider OAuth 流程
  - [5.3_Telemetry_Layer.md](./05-Infra/5.3_Telemetry_Layer.md): vendor-neutral typed telemetry 与 Span / Metric / MemoryRecorder
  - [5.4_TUI_and_Modern_CLI_Surfaces.md](./05-Infra/5.4_TUI_and_Modern_CLI_Surfaces.md): `pi-tui` 差分渲染/原生 N-API/OSC 协议、`coding-agent` 4 内置扩展、现代核心模块与 `install-lock`/Nix/Bun 发行面

## 按问题读

- 想先搞清"Agent 到底是什么、怎么配置、有哪些钩子": 读 [1.1_Agent_Info.md](./01-Anatomy/1.1_Agent_Info.md)
- 想看"消息怎么从用户输入变成 LLM 可理解的内容，以及自定义消息怎么注入": 读 [1.2_Message_Graph.md](./01-Anatomy/1.2_Message_Graph.md)
- 想看"工具为什么有三层类型系统、怎么注册、怎么控制执行顺序": 读 [1.3_Tool_Registry.md](./01-Anatomy/1.3_Tool_Registry.md)
- 想看"扩展怎么加载、事件怎么扇出、runtime provider 怎么注册": 读 [1.4_Extension_System.md](./01-Anatomy/1.4_Extension_System.md)
- 想看"Agent 一次回答为什么会分多轮继续跑、steering 和 follow-up 有什么区别": 读 [2.1_The_Loop.md](./02-Runtime/2.1_The_Loop.md)（双层循环主干）+ [2.6_Queue_Modes.md](./02-Runtime/2.6_Queue_Modes.md)（队列模式）
- 想看"Agent 的双层 loop 和 stream/execute pipeline": 读 [02-Runtime/](./02-Runtime/README.md)
- 想看"compaction、token 估算、session tree 与 durable session": 读 [03-Memory/](./03-Memory/README.md)
- 想看"durable Harness、skills、system prompt、bash/edit/write 与 durable tools 怎么执行": 读 [04-Harness/](./04-Harness/README.md)
- 想看"AI API adapter、OAuth 鉴权与 telemetry": 读 [05-Infra/](./05-Infra/README.md)

## 写作定调（统一标准）

今后章节正文统一采用"能力设计视角"，默认顺序如下：

1. `现象是什么`
2. `核心矛盾是什么`
3. `实现思想是什么`
4. `在 Agent 能力面里的影响是什么`
5. `源码锚点是什么`
6. `最小例子是什么`

执行要求：
- 规则只在本 README 定义，不在每篇正文重复写"写作规范"段落。
- 每篇必须保留源码锚点（至少 2 个有效文件/函数锚点，使用符号名而非易漂移行号）。
- 例子必须可验证，至少写清"你会观察到什么信号/结果"。
- 避免"先贴源码再讲问题"的旧顺序；优先 `问题 -> 思想 -> 影响 -> 证据 -> 例子`。

## 章节独立性判据（何时应合并）

- `现象` 必须能让读者在 1 段内看懂"这篇在解释什么运行问题"；如果只能写成"本篇补充上一章"，默认不独立成篇。
- `核心矛盾` 必须明确至少两条会互相拉扯的目标；如果只剩术语罗列（例如仅列模块名），应并入上游章节的"实现思想"小节。
- 单篇若无法给出可验证的最小例子（看不到可观察信号），优先合并，不勉强保留。

## 已知缺口（v1.10.0 口径）

| 目录/包 | 一句话 | 优先级 |
|---------|--------|--------|
| `packages/ai/src/compat.ts` | legacy extension 全局 API 兼容入口（`packages/ai/src/compat/extension-oauth-types.ts` 仅保留旧 OAuth 类型） | 低 |

（注：`packages/coding-agent/src/extensions/` 4 个内置扩展与 `packages/tui` 已由 [5.4_TUI_and_Modern_CLI_Surfaces.md](./05-Infra/5.4_TUI_and_Modern_CLI_Surfaces.md) 覆盖；`packages/env` 与 `packages/schema` 已由 [`architecture-next/env-daemon.md`](../architecture-next/env-daemon.md) 与 [`architecture-next/schema.md`](../architecture-next/schema.md) 覆盖。）

## 收敛说明

- 当前 5 个 section（01-Anatomy / 02-Runtime / 03-Memory / 04-Harness / 05-Infra），共 27 篇叶子文档。
- 全目录已按 v1.11.0（commit `968e93846`）完成架构口径与源码锚点对齐；各篇正文面向当前代码树撰写，历史演进记录统一归档在文末 `## 版本史`。
- 未来如果 `packages/agent`、`packages/coding-agent` 与 `packages/durable` 的职责边界继续演化，需要同步更新本目录映射。

---

## 版本史

<!-- archive -->
- **v0.75.3 → v0.83.0**：初版文档基于 v0.75.3 源码编写；v0.83.0 发生 API 演进（`AgentEvent` 仍在 `packages/agent/src/types.ts`、`AgentSessionEvent` 在 `packages/coding-agent/src/core/agent-session.ts`；`ExecutionEnv` → `Models`；`ThinkingLevel` 新增 `"xhigh"`/`"max"`；早期曾增设 `packages/agent/src/harness/tools/`）。
- **v0.84.0 → v0.84.3**：`packages/agent` 曾试验 lane-based session v4 与 `AgentLane` 骨架，新增 `powershell` 工具与 jiti 四模式；详见 [`../_change_log/0003-v0.83.0-to-v0.84.2.md`](../_change_log/0003-v0.83.0-to-v0.84.2.md) 与 [`../_change_log/0004-v0.84.2-to-v0.84.3.md`](../_change_log/0004-v0.84.2-to-v0.84.3.md)。
- **v0.84.4 → v0.86.1**（sync 0006）：agent 包 328 commits 重构 durable harness / session v4；ai 包引入 branded `TranscriptContext` 与 `SystemMessage`（`state.systemPrompt` 变为 readonly，#9548）；新增 Meta Muse OAuth。详见 [`../_change_log/0006-v0.84.4-to-v0.86.1.md`](../_change_log/0006-v0.84.4-to-v0.86.1.md)。
- **v0.86.1 → v1.0.0**（sync 0007）：`packages/agent` 断崖收缩——`packages/agent/src/harness/`、`packages/agent/src/search/`、`benchmark/` 整体删除（7fd478a2e，-97k 行），`packages/agent/src/` 只保留 6 个核心文件；持久运行时迁入独立包 `packages/durable`。详见 [`../_change_log/0007-v0.86.1-to-v1.0.0.md`](../_change_log/0007-v0.86.1-to-v1.0.0.md)。
- **v1.0.0 → v1.4.0**（sync 0008–0010）：MCP 客户端包与内置扩展落地、`--tools` 支持通配符、工具 exposure 五档、codemode/tool-search；`packages/protocol`/`client`/`server` 整栈删除；`packages/durable` 引入 `sleeping` 状态、SQLite schema v2、crash-loop guard 与 IndexedDB 后端。详见 [`../_change_log/0010-v1.2.0-to-v1.4.0.md`](../_change_log/0010-v1.2.0-to-v1.4.0.md)。
- **v1.5.0 → v1.10.0**：参数校验底座替换为 `@earendil-works/pi-schema`；`packages/telemetry` 独立成包（不再由 `agent` re-export），补写 `5.3_Telemetry_Layer.md`（叶子数 25 → 26）；`packages/durable` 扩至 5 种存储后端（含 `StoreStorage`）、SQLite schema v3、`ToolPark`/Signals/Gates、`pi.tool` v5、`./tools`（11 文件）与 `./env`；`packages/coding-agent` 扩展至 41 个事件重载、pending namespaces、`system-prompt.ts` XML 分段与 `<model>` 注入；`packages/ai` 目录生成器全面迁至 `packages/ai/catalog/`、`api/` 扩至 56 文件（19 `.lazy.ts`）、`auth/` 扩至 20 文件（10 provider OAuth）。
<!-- /archive -->

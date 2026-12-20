# 02-Runtime: Agent 运行时

## 先抓一次 Run 的协作全景

`2.1`–`2.7` 不是七个孤立章节，而是同一次 `prompt()` 调用里互相咬合的七个横切面：用户发一句话，双队列控制何时进门（`2.6`），双层循环决定回合边界（`2.1`），双段管线处理流与工具（`2.2`），LLM Bridge 把多协议收敛成统一流（`2.3`），出错时由三层重试调度接手（`2.4`），全程由 `AbortController.signal` 横向穿透取消（`2.7`），最后落进 append-only 树形会话（`2.5`）。

![02-Runtime：单次运行中 2.1–2.7 七个模块的协作总览](figures/runtime-overview.svg)

## 三句话带走骨架

- **主链只有三条组件**：`runLoop()`（`2.1`）→ `streamAssistantResponse() / executeToolCalls()`（`2.2`）→ `streamSimple()`（`2.3`）。
- **两套守卫保可靠性**：双队列 + `activeRun` 防止并发踩状态（`2.6`）；三层重试严格区分 transient / quota / context overflow（`2.4`）。
- **一条取消线 + 一棵历史树**：正常、报错、中止都必发 `agent_end`（`2.7`）；两套会话体系各司其职，`SessionManager` 管应用层 JSONL v3，`packages/durable/src/session/` 管持久运行时（`2.5`）。

---

## 深水区：问题驱动阅读路径与文件索引

### 问题驱动阅读路径

#### "为什么一次回答会拆成多个 turn？"

Agent 并不会在一次 LLM 调用后立即返回。它会在一个双层循环中反复"思考-行动-观察"：内层循环处理 tool call 链条（模型返回 tool_use → 执行 → 结果注入上下文 → 再次请求），外层循环处理 follow-up 消息（用户介入）。

**阅读顺序：** 2.1（双层循环结构）→ 2.2（streamAssistantResponse / executeToolCalls 的回合边界）→ 2.6（followUp 队列如何驱动外层循环）

#### "为什么会自动重试、显示 busy？"

pi-mono 在两层都有重试机制：pi-ai 层在 `StreamOptions` 中携带 `maxRetries/maxRetryDelayMs`，由 SDK 本身做 HTTP 级重试；coding-agent 层在 AgentSession 中监听 `agent_end` 事件，对可重试错误（overloaded/rate-limit/5xx）执行指数退避后通过 `agent.continue()` 重新进入 loop。

**阅读顺序：** 2.4（双层重试结构）→ 2.6（SingleFlight/Busy gate 如何阻止并发 prompt）→ 2.7（重试期间的 abort 信号传播）

#### "流式输出怎么做的？取消怎么做的？"

从 `streamSimple()` 的顶层入口，经过 api-registry 路由到具体 provider，provider 将 pi-mono 统一消息格式转为 provider 原生格式（如 Anthropic Messages API），发起 HTTP streaming 请求，将 SSE/NDJSON 事件流转换为统一的 `AssistantMessageEventStream`。取消信号通过 `AbortController` 从 Agent 层一路传递到 provider 层的 HTTP 请求和 tool 执行。

**阅读顺序：** 2.3（LLM Bridge 的 provider 注册与 Context 转换）→ 2.2（processor 中如何消费 SSE 事件流并 emit message_update）→ 2.7（cancel 信号从 agent.abort() 到 provider 的传播路径）

#### "Session 的状态模型和事件模型如何支撑 Runtime？"

Session 是一个 append-only 树形结构。**注意模型归属**：coding-agent 的 `SessionManager`（`packages/coding-agent/src/core/session-manager.ts`）使用 `SessionEntry` 11 元 union（本目录 2.5 与 03-Memory/3.4 描述的就是它）；持久运行时会话则由独立包 `packages/durable/src/session/` 承载（7 个源文件，5 种存储后端，见 03-Memory/3.5），旧 `packages/agent` 内置的 harness/session 代码已于 v1.0.0 移除。coding-agent 的 `buildSessionContext()` 从当前 leaf 走到 root，在 compaction 边界处截断，注入 compaction summary 后拼接出 LLM 可消费的消息列表。这个模型同时支撑了分支/导航/分支摘要/重放等功能，而这些功能都依赖于 Runtime 层的 turn 边界、消息生命周期事件。

**阅读顺序：** 2.5（Session 树形模型与上下文构建）→ 2.6（队列如何与 runtime 的 turn 边界协作）

### 文件索引

| 文件 | 标题 | 核心关注点 |
|------|------|-----------|
| 2.1 | The Loop | `runLoop()` 双层循环、turn 边界、`prepareNextTurn`、`finishTurn`、`prepareRequest` |
| 2.2 | Processor | `streamAssistantResponse()` 与 `executeToolCalls()` 的流水线 |
| 2.3 | LLM Bridge | pi-ai 的 `streamSimple`、api-registry、provider 注册与 Context 转换 |
| 2.4 | Retry Scheduler | 双层重试：provider 级 HTTP 重试 + agent 级"可重试错误"回合重试（`_prepareRetry`→`agent.continue()`，非工具执行失败） |
| 2.5 | Session Service | `SessionManager` 树模型、JSONL v3 存储、上下文重建与 `packages/durable/src/session/` 分界 |
| 2.6 | Queue Modes | steering/followUp 双队列、QueueMode（all/one-at-a-time）、SingleFlight |
| 2.7 | Cancellation | AbortController 传播链、abort 后的事件表面、扩展 abort 支持 |

---

## 版本史

<!-- archive -->
- **v0.75.3 → v0.86.1**：本节正文初版基于 v0.75.3 编写，v0.83.0–v0.86.1 历经 `AgentEvent`/`AgentSessionEvent` 分层、`ExecutionEnv`→`Models`、`SystemMessage` 随 transcript 携带、新增 `2.7_Cancellation.md` 与 `maxAgentDelayMs` 退避上限。
- **v1.0.0 → v1.10.0**：`shouldStopAfterTurn` 由 `finishTurn` 取代；新增 `prepareRequest` 与 `Agent.peekQueuedMessages()`；流式 tool-call 参数升级为增量解析；旧 `packages/agent/src/harness/` 已删除，持久会话由 `packages/durable/src/session/` 独立承接。
<!-- /archive -->

本节拆解 pi-mono `@earendil-works/pi-agent-core` 与应用层在一次完整 prompt→response→tool→response 回合中的驱动、流转与约束机制。七篇文档分别聚焦一个横切关注点，按问题驱动的阅读路径组织。

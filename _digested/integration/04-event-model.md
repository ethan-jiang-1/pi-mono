# 04 Event Model：自己的 UI 怎么听 pi-mono

写自定义聊天 UI 时，最常见的三个坑是：以为 RPC 事件外面包了一层 `{"type":"event"}`、把 `agent_end` 当成彻底空闲、以及在流式输出时直接把每帧完整消息快照推给前端导致平方级传输膨胀。

下面这张图先给你完整投影骨架：单次 run 的 `snake_case` 事件时序、SDK 完整对象经 `toJsonEvent()` 裁剪后的 wire 纯 delta，以及 RPC stdout 上仅有的四类顶层记录。

![事件模型：SDK 完整事件 vs Wire Delta 裁剪与排序](figures/event-model-delta-stream.svg)

## 先记住五条核心判断

- **RPC stdout 没有外层 `event` 包装，也没有 `ended` 记录**：顶层只有 `response`、`JsonAgentSessionEvent`、`extension_ui_request`、`extension_error` 四类 JSON 对象。
- **`message_update` 在 wire 上是纯 delta**：`toJsonEvent()` 剥离了累积 `message` 与 `partial` 快照（防止长输出平方膨胀），只保留恒定大小 `usage` 与单个 delta；UI 按 `contentIndex` 拼装，并在 `message_end` 到达时做权威替换。
- **idle 判定只看 `agent_settled`**：`agent_end.willRetry === true` 时还会紧跟自动重试或溢出 compaction；若 RPC `prompt` 应答 `data.disposition === "handled"`，则不会启动 run，也不要等待 `agent_settled`。
- **扩展事件面远大于 wire 事件面**：`ExtensionAPI.on()` 共 41 个重载（返回取消函数），多数扩展专属事件不上 wire，也不进入 `session.subscribe()`。
- **Track 2 不再手工拼装推式事件**：Durable 已删除旧 `watchEvents()`，改为经 Chord `WatchHandle` 观察窗口化的 `ConversationView` 与强类型文档。

---

## 深水区：事件全集、delta 拼装与 41 个扩展事件

## 为什么事件模型是 UI harness 的核心

无 TUI 集成不能只靠一次函数返回值撑起完整交互。Agent 会流式输出文本与思考内容、发起并执行工具、上报长运行工具进度、遇错自动重试、触发 compaction、最后进入 idle。宿主 UI 需要把这些事件投影成自己的 timeline、tool cards、状态栏和错误提示。

Track 1（`pi-coding-agent`）的两条事件通道：

- **SDK**：`session.subscribe(listener)` — 返回取消订阅函数 `() => void`，不是 EventEmitter 风格的 `.on()`。
- **RPC**：stdout 上的顶层 JSONL 事件行（每条记录本身就是事件对象，没有外层 `{"type":"event",...}` 包装）。

事件类型定义在两处：

- [`packages/agent/src/types.ts`](../../packages/agent/src/types.ts) `AgentEvent` — Agent 内核级事件：agent 边界、turn、消息、工具执行。
- [`packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) `AgentSessionEvent` — 基于 `AgentEvent`（将 `agent_end` 扩展为带 `willRetry`，并为嵌套 `ctx.executeTool()` 的 `tool_execution_*` 增加可选 `parentToolCallId`），叠加 session 级事件（`agent_settled`、队列、compaction、重试、bash 流等）。

SDK 的 `session.subscribe()` 直接接收 `AgentSessionEvent`；JSON 模式与 RPC 模式的 stdout 输出会经 `toJsonEvent()`（[`packages/coding-agent/src/modes/json-event.ts`](../../packages/coding-agent/src/modes/json-event.ts)）转为 `JsonAgentSessionEvent`，对 `message_update` 做 wire 级增量裁剪。

## Session / Wire 事件全集（`AgentSessionEvent`）

所有事件名均为 `snake_case`（不存在点分事件名）：

| 事件类别 | `type` 值 | 关键字段与作用 |
|---|---|---|
| **Agent 生命周期** | `agent_start` / `agent_end` / `agent_settled` | `agent_end` 带 `messages` 与 `willRetry`；`agent_settled` 带 `aborted: boolean`，表示无待执行重试/compaction/队列续跑，**idle 判定以它为准** |
| **Turn 生命周期** | `turn_start` / `turn_end` | 一轮 assistant 响应及其工具调用结果；`turn_end` 带完整 `message` 和 `toolResults` |
| **消息生命周期** | `message_start` / `message_update` / `message_end` | `AgentMessage` 生命周期；`message_update` **只对 assistant 流式输出触发**，wire 上仅带 `usage` 与 delta |
| **工具执行** | `tool_execution_start` / `tool_execution_update` / `tool_execution_end` | 按 `toolCallId` 关联；`update` 带 `partialResult`，`end` 带 `result`、`isError` 与可选 `durationMs`；嵌套工具调用（`ctx.executeTool()`）额外带 `parentToolCallId` |
| **队列** | `queue_update` | `steering` 与 `followUp` 的完整当前队列快照 |
| **Compaction** | `compaction_start` / `compaction_end` | `reason` 为 `"manual" \| "threshold" \| "overflow"`；`end` 带 `result`、`aborted`、`willRetry`、`errorMessage?` |
| **摘要重试** | `summarization_retry_scheduled` / `summarization_retry_attempt_start` / `summarization_retry_finished` | compaction 或 branch summary 遇错时的重试调度与开始/结束 |
| **自动重试** | `auto_retry_start` / `auto_retry_end` | provider 临时错误后的自动重试进度与最终结果 |
| **Bash 流输出** | `bash_execution_update` | `executeBash()` / RPC `bash` 的流式 stdout/stderr `delta`（RPC `bash` 带 `id` 时回显同一 `id`） |
| **会话状态杂项** | `entry_appended` / `session_info_changed` / `thinking_level_changed` | 扩展通过 `pi.appendEntry()` 追加条目、session 改名、思考深度变化 |

## `message_update` 怎么渲染：delta 拼装模型

JSON 与 RPC wire 上的 `message_update` **只带增量 delta，不带累积 `message` 或 `assistantMessageEvent.partial` 快照**，避免长输出随长度呈平方级膨胀。

拼装规则（见 [`packages/coding-agent/src/modes/json-event.ts`](../../packages/coding-agent/src/modes/json-event.ts) 与 [`packages/coding-agent/docs/json.md`](../../packages/coding-agent/docs/json.md)）：

1. `message_start` → 收到初始 `AgentMessage`。
2. `message_update` → wire 上仅含 `{ type: "message_update", usage, assistantMessageEvent }`（SDK 进程内还含完整 `message`）。其中 `usage` 是大小恒定的累积用量快照。
3. `message_end` → **最终权威 `AgentMessage`**，到达时整体替换本地拼装态。

`assistantMessageEvent` 的 delta 变体（定义见 [`packages/ai/src/types.ts`](../../packages/ai/src/types.ts) `AssistantMessageEvent`）：

- **文本块**：`text_start` / `text_delta` / `text_end`（按 `contentIndex` 定位，`text_end` 带完整 `content`）。
- **思考块**：`thinking_start` / `thinking_delta` / `thinking_end`。
- **工具调用块**：`toolcall_start`（wire 上经 `toJsonEvent()` 额外注入了 `id` 与 `toolName`，可直接开 tool card）/ `toolcall_delta`（参数 JSON 片段）/ `toolcall_end`（带完整 `toolCall`）。
- **流边界**：`start`、`done`（`reason` + `message`）、`error`（`reason` + `error`）；正常 agent loop 会将其翻译为 `message_start` / `message_end`。

UI 投影建议：

- **text bubble**：按 `contentIndex` 缓冲 `text_delta`，`text_end` / `message_end` 定稿。
- **reasoning collapsible**：按 `contentIndex` 缓冲 `thinking_delta`，`thinking_end` 定稿。
- **tool card**：`toolcall_start` 拿到 `id` 与 `toolName` 即开卡，配合 `tool_execution_start` / `update` / `end` 渲染执行状态（注意用 `parentToolCallId` 区分或嵌套展示 codemode 等子调用）。
- **error / retry banner**：消费 `auto_retry_*`、`summarization_retry_*` 与 `message_end` 中的 error `stopReason`。
- **turn divider**：用 `turn_start` / `turn_end` 划分轮次；懒加载 UI 甚至可以只消费 `turn_end` 的权威 `message` 与 `toolResults`。

> **custom message 时序**：扩展在 run 中途调用 `pi.sendMessage(..., { triggerTurn: false })` 发送的自定义消息会暂存，待 `turn_end` 末尾再 flush 并发出 `message_start` / `message_end`，确保不会插入 assistant tool call 与其 tool result 之间。

## 扩展事件面：`ExtensionAPI.on()`（41 个事件重载）

[`packages/coding-agent/src/core/extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts) 的 `ExtensionAPI.on(event, handler)` 共声明 **41** 个事件重载，每个调用均返回取消函数 `() => void`。`ExtensionRunner` 每次分发前会对 handler 列表做快照（`snapshotEventHandlers()`），因此在 handler 执行期间新增或取消订阅只影响后续分发，不会破坏当前遍历。

按类别对照这 41 个事件（其中标注"扩展专属"的不进入 `session.subscribe()` 与 RPC wire）：

| 分组 | 事件名（共 41 个） | 说明 |
|---|---|---|
| **信任与资源（3）** | `project_trust`、`resources_discover`、`mcp_servers_change` | 扩展专属；项目信任决策、动态资源发现、MCP server 列表变更 |
| **Session 生命周期（10）** | `session_start`、`session_info_changed`、`session_before_switch`、`session_before_fork`、`session_before_compact`、`session_compact`、`session_compact_failed`、`session_before_tree`、`session_tree`、`session_shutdown` | 除 `session_info_changed` 同步上 wire 外，其余为扩展专属；`*_before_*` 可拦截取消或定制摘要，`session_compact_failed` 在 compaction 失败/中止时通知 |
| **上下文与 Provider 管线（7）** | `context`、`context_with_system`、`cache_warming_decision`、`before_provider_request`、`before_provider_headers`、`after_provider_response`、`provider_stream_event` | 扩展专属；`context` 不再暴露 system 消息（改 system 消息用 `context_with_system`）；`after_provider_response` 对 4xx/5xx 与每次重试均触发；`provider_stream_event` 透传归一化前原始流事件 |
| **Agent 与边界（5）** | `before_agent_start`、`agent_start`、`agent_end`、`agent_before_settle`、`agent_settled` | `before_agent_start` 支持返回 `systemPrompt` 做本轮投影替换（不写入 transcript）；`agent_before_settle` 与下述 `turn_end` 为 actionable 边界事件，经 `emitBoundary()` 可返回 `{ entries, continue }`；`agent_settled` 的 deferred run 推迟到全部 settled handler 完成后执行 |
| **UI 提示与 Turn（4）** | `ui_prompt_start`、`ui_prompt_end`、`turn_start`、`turn_end` | `ui_prompt_*` 扩展专属，经微任务异步通知阻塞式 UI 对话框前后；扩展侧 `TurnEndEvent` 额外携带 `messageEntryId`/`toolResultEntryIds` 与边界态（SDK/RPC wire 上的 `turn_end` 形态不变） |
| **消息与工具执行（6）** | `message_start`、`message_update`、`message_end`、`tool_execution_start`、`tool_execution_update`、`tool_execution_end` | 与 `AgentSessionEvent` 对应；扩展侧 `message_end` 还可返回替换后的同角色消息 |
| **模型与思考选择（2）** | `model_select`、`thinking_level_select` | 扩展专属；模型切换与思考深度切换通知 |
| **拦截与输入（4）** | `tool_call`、`tool_result`、`user_bash`、`input` | 扩展专属；`tool_call` 可阻断/`terminate`/就地改参数，`tool_result` 可改写结果，`user_bash` 为 fail-closed（仅返回 `undefined` 放行），`input` 可拦截或改写用户输入（含 RPC `steer`/`follow_up`） |

> 计数校验：3 + 10 + 7 + 5 + 4 + 6 + 2 + 4 = **41** 个 `ExtensionAPI.on()` 重载，与 `packages/coding-agent/src/core/extensions/types.ts` 完全一致。

## `tool_execution_*` 与 `bash_execution_update`

- `tool_execution_start`：工具开始执行（`toolCallId`、`toolName`、`args`，可选 `parentToolCallId`）。
- `tool_execution_update`：工具上报中间结果（`partialResult`）。
- `tool_execution_end`：工具执行结束（`result`、`isError`、可选 `durationMs`）。
- 直接执行的 bash（`session.executeBash()` 或 RPC `bash`）额外通过 `bash_execution_update` 发送纯文本 stdout/stderr `delta`（带命令 `id` 关联）。

## 完成判断：SDK 与 RPC 的区别

- **SDK**：`await session.prompt()` 对被接受并启动的 run 会等待其完成（含自动重试）后再 resolve；若 `prompt()` 因正在运行而仅入队（`streamingBehavior`）或被扩展命令处理，则会更早返回。需要等待包括队列续跑和 compaction 在内的彻底空闲时，调用 `await session.waitForIdle()` 或监听 `agent_settled`。
- **RPC**：`prompt` 命令的 `response` 在 preflight 接受后立即返回，payload 为 `data: { disposition: "started" | "queued" | "handled" }`。
  - 若 `disposition === "handled"`：没有启动 run，**不要**等待 `agent_settled`。
  - 若 `disposition === "started"` 或 `"queued"`：持续读取 stdout 事件，直到收到顶层 `{"type":"agent_settled",...}`。
- **`agent_end` 不是最终空闲信号**：`agent_end.willRetry === true` 时后面还会紧跟 `auto_retry_*` 或溢出 compaction 重试。

## 权限和阻断：hook 模型

pi-mono 使用 hook 而不是内建 HTTP 审批端点：

- **SDK 路线**：在 `DefaultResourceLoader` 注入内联扩展订阅 `tool_call`（可 `await` 宿主 UI 确认弹窗后返回 `{ block: true, reason }` 或放行），或自定义 `customTools` 在 `execute` 内做审批；直接使用 `pi-agent-core` 时在 `AgentLoopConfig` 提供 `beforeToolCall` / `afterToolCall`。
- **RPC 路线**：宿主可为子进程安装一个权限扩展，在 `tool_call` 中调用 `ctx.ui.confirm(...)`——RPC 服务端会自动发出 `extension_ui_request` 到 stdout 并挂起等待宿主的 `extension_ui_response`（见下文 Extension UI 协议）。

## RPC stdout 上的四类顶层记录

RPC 模式下，stdout 每行都是一个独立 JSON 对象，宿主按顶层 `type` 分发到四类记录：

```json
{"id":"req-1","type":"response","command":"prompt","success":true,"data":{"disposition":"started"}}
{"type":"message_start","message":{"role":"assistant","content":[],"stopReason":"pending"}}
{"type":"message_update","usage":{...},"assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"I'll fix the auth tests."}}
{"type":"tool_execution_end","toolCallId":"call_1","toolName":"read","result":{...},"isError":false,"durationMs":12}
{"type":"extension_ui_request","id":"ui-1","method":"confirm","title":"Run bash?","message":"npm test"}
{"type":"extension_error","extensionPath":"...","event":"tool_call","error":"..."}
{"type":"agent_settled","aborted":false}
```

1. `type === "response"` → 命令应答（`RpcResponse`，按 `id` 关联 pending 请求）。
2. `type === "extension_ui_request"` → 扩展 UI 请求（`RpcExtensionUIRequest`，对话框类请求需经 stdin 回复 `extension_ui_response`）。
3. `type === "extension_error"` → 扩展执行异常通知。
4. 其余 `type` → 顶层 `JsonAgentSessionEvent`（`agent_start`、`message_update`、`tool_execution_*`、`agent_settled` 等）。

> **注意**：不存在 `{"type":"event","event":...}` 外层包装，也不存在 `{"type":"ended"}` 记录。

## 重连恢复与事件批处理

### 重连恢复

RPC 子进程崩溃或断连后，宿主不能假设拿到了全部历史事件：

1. 重新 spawn RPC 子进程（或重新创建 `AgentSession` / `AgentSessionRuntime`），通过 `--session <path>` / `SessionManager.open()` 打开持久化 JSONL 文件。
2. 调用 RPC `get_state`（或读 SDK getter `session.state`）恢复运行状态与当前模型/思考深度。
3. 调用 RPC `get_messages` / `get_entries`（或读 SDK getter `session.messages` / `session.sessionManager.getEntries()`）重建消息历史。
4. 确认空闲状态后再决定重试或继续交互。

### 事件批处理

流式文本 delta 高频到达时，建议在 UI 渲染层做帧节流（如 16ms 批处理合并增量再更新视图），参考 [`packages/coding-agent/src/modes/interactive/`](../../packages/coding-agent/src/modes/interactive/) 中的批处理策略。

## Extension UI 协议

扩展通过 `ExtensionUIContext` 请求交互式 UI（`select`、`confirm`、`input`、`editor`、`notify`、`setStatus`、`setWidget`、`setTitle`、`set_editor_text`）。RPC 模式已将其映射为 `RpcExtensionUIRequest` / `RpcExtensionUIResponse`（[`packages/coding-agent/src/modes/rpc/rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts)）；SDK 宿主如需承接，可在 `session.bindExtensions({ uiContext })` 中提供自定义 `ExtensionUIContext` 实现。

## Track 2（Durable）的状态观察模型对照

本篇描述的是 Track 1（`pi-coding-agent`）的推式事件流模型。如果产品切到 Track 2（`@earendil-works/pi-durable` + `@earendil-works/chord` v2），UI 不再通过事件流手工拼装状态：Durable 已在 v1.5.0 删除旧 `watchEvents()`，改为通过 Chord 的 `WatchHandle` 直接观察窗口化的 `ConversationView`（默认最新 50 条、上限 100 条增量折叠，超限退回根替换）与强类型文档（`pi.live`、`pi.inbox`、`pi.usage`、`pi.agent`）。详见 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md) 与 [`../architecture-next/chord.md`](../architecture-next/chord.md)。

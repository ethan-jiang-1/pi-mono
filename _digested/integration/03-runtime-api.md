# 03 Runtime API：SDK/RPC 调用顺序

真要写代码接 `pi-coding-agent` 时，最容易翻车的是**顺序和归属**：忘了先订阅再发 `prompt` 会漏掉快速完成的流；在 `SessionManager` 上找 `fork()` / `switchSession()` 会扑空；在 RPC 上无视 `disposition: "handled"` 会一直死等 `agent_settled`。

先看这张时序图和下方速查表，再去翻后面的长代码块。

![SDK 与 RPC 最小闭环时序与会话替换路径](figures/sdk-rpc-call-sequence.svg)

## 先记住四条核心判断

- **先订阅再发 `prompt`**：SDK 调 `session.subscribe(listener)`（返回取消函数）；RPC 持续消费 stdout LF-only JSONL 行。
- **看准 `disposition` 与 `agent_settled`**：SDK `prompt()` 对被接受的 run 等完成后 resolve；RPC `prompt` 立即回 `response.data.disposition`——为 `"handled"` 时不会触发 `agent_settled`，不要死等。
- **`SessionManager` 没有 `fork()` / `switchSession()`**：它只管 JSONL v3 条目树与持久化；会话替换必须走 `AgentSessionRuntime` 并用 `setRebindSession()` 重订新 session 事件。
- **SDK 默认不自动挂载内置扩展**：CLI 默认加载 `codemode` / `tool_search` / `mcp` / `llama`；SDK 需显式传给 `DefaultResourceLoader` 并 `await session.bindExtensions({})`（触发 `session_start` 后 MCP 才连接）。

### 速查地图（跳到对应代码块）

| 你要做什么 | SDK 入口 | RPC 命令 / 机制 | 下文段落 |
|---|---|---|---|
| 创建会话 | `createAgentSession({ modelRuntime, ... })` | 启动即带默认会话（`--mode rpc`） | `1. SDK 路线` / `2. RPC 路线` |
| 发输入 / 插话 / 取消 | `prompt()` / `steer()` / `followUp()` / `abort()` | `prompt` / `steer` / `follow_up` / `clear_queue` / `abort` | `发送 prompt、排队与取消` |
| 订阅事件 | `session.subscribe(listener)`（完整事件） | stdout 顶层 `JsonAgentSessionEvent`（纯 delta） | `订阅事件` / `基础调用序列` |
| 新建 / fork / 切换会话 | `AgentSessionRuntime`（`fork(before\|at)` / `switchSession`） | `new_session` / `fork` / `clone` / `switch_session` | `会话替换` |
| 查状态 / 导出 / bash | `session.state` / `session.messages` / `exportToJsonl()` | `get_state` / `get_messages` / `export_html`（无 JSONL 导出） | `单会话操作与查询` |
| 判断彻底空闲 & 关机 | `waitForIdle()` / `agent_settled` / `runtime.dispose()` | 顶层 `agent_settled` / stdin EOF 有序关机 | `3. 完成判断与状态机` |

---

## 深水区：完整 API 参数、代码示例与成帧规则

## 最小闭环

一个无 TUI harness 的最小闭环是：

1. 创建 Session（SDK `createAgentSession` / `createAgentSessionRuntime`，或 RPC 子进程 `pi --mode rpc`）。
2. 订阅事件（SDK `session.subscribe(listener)`，或持续读取 RPC stdout JSONL 行）。
3. 发送 prompt（SDK `session.prompt()`，或 RPC `{"type":"prompt",...}`）。
4. 处理流式事件、权限、compaction 与会话替换。
5. 确认 session 进入 idle（`agent_settled` / `session.waitForIdle()`）并在退出时清理资源。

pi-mono 自己的 interactive mode（基于 `@earendil-works/pi-tui`）也走同一套 `AgentSessionRuntime` + `AgentSession` API。

## 1. SDK 路线：in-process

### 创建单会话：`createAgentSession`

```ts
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";

const { session, extensionsResult, modelFallbackMessage } = await createAgentSession({
  cwd: "/path/to/project",                   // 工作目录，默认 process.cwd()
  agentDir: undefined,                       // 可选：全局配置目录，默认 ~/.pi/agent
  model: myModel,                            // 可选：pi-ai Model 实例
  thinkingLevel: "medium",                   // "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
  scopedModels: [                            // 可选：模型轮换范围
    { model: opusModel, thinkingLevel: "xhigh" },
    { model: haikuModel },
  ],
  tools: ["read", "bash", "edit", "write"],  // 可选：白名单（支持 * 通配），或纯 ["+name", "-name"] 增量修饰符
  excludeTools: ["bash"],                    // 可选：黑名单（在 tools 之后应用，含 MCP 工具）
  noTools: undefined,                        // 可选："all" | "builtin"
  customTools: [],                           // 可选：自定义 ToolDefinition[]
  modelRuntime: myRuntime,                   // 可选：统一的 ModelRuntime（替代旧 authStorage + modelRegistry）
  resourceLoader: myLoader,                  // 可选：自定义 ResourceLoader / DefaultResourceLoader
  sessionManager: SessionManager.inMemory(), // 可选：默认 SessionManager.create(cwd, ...)
  settingsManager: mySettingsManager,        // 可选：默认 SettingsManager.create(cwd, agentDir)
  sessionStartEvent: myMetadata,             // 可选：传给扩展 session_start 的元数据
});
```

`CreateAgentSessionOptions` 与 `CreateAgentSessionResult` 定义在 [`packages/coding-agent/src/core/sdk.ts`](../../packages/coding-agent/src/core/sdk.ts)。

注意两点：

- **认证与模型运行时**：`modelRuntime` 是统一的认证与模型入口（`ModelRegistry` 保留为提供给扩展的 facade，见 [`agent/05-Infra/5.2_AI_Auth_Subsystem.md`](../agent/05-Infra/5.2_AI_Auth_Subsystem.md)）。
- **内置扩展按需显式挂载**：CLI 默认加载 `codemode`、`tool_search`、`mcp`、`llama` 内置扩展，而 SDK 会话默认不自动加载它们。如需启用，将 `createCodemodeExtension()`、`createToolSearchExtension()`、`createMcpExtension()` 传给 `DefaultResourceLoader` 的 `extensionFactories`，并调用 `await session.bindExtensions({})` 以触发 `session_start`（MCP server 在 `session_start` 时连接）。

### 发送 prompt、排队与取消

```ts
// 初始 prompt：被接受并启动 run 时，Promise 在该 run 完成（含自动重试）后 resolve
await session.prompt("fix the failing tests in src/auth.ts");

// 若 session 正在流式运行，调用 prompt() 必须显式指定 streamingBehavior，否则抛错
// 同一 tick 并发到达空闲 session 的第二次 prompt() 也会按 streamingBehavior 入队，不再触发并发冲突
await session.prompt("also check edge cases", { streamingBehavior: "followUp" });

// 直接排队 steer / followUp：返回 Promise<"queued" | "handled">
const steerDisposition = await session.steer("use vitest, not jest");
const followUpDisposition = await session.followUp("also add tests for the edge case");

// 取消当前操作并等待 idle
await session.abort();
```

`AgentSession.prompt()` 签名返回 `Promise<void>`（消息 ID 从 `message_start`/`message_end` 事件获取）。`steer()` 与 `followUp()` 均走扩展 `input` 管线，返回 `QueuedInputDisposition`（`"queued"` 或被扩展消费时的 `"handled"`）。

### 订阅事件

```ts
// AgentSession.subscribe(listener) 返回取消函数，不是 EventEmitter 风格的 .on()
// SDK 订阅拿到的是完整 AgentSessionEvent（message_update 带累积 message）；
// JSON/RPC wire 上会经 toJsonEvent() 裁剪为纯 delta。
const unsubscribe = session.subscribe((event) => {
  switch (event.type) {
    case "message_start":
      // 消息开始（system / user / assistant / toolResult）
      break;
    case "message_update":
      // assistant 流式更新：event.assistantMessageEvent 是单个 delta
      break;
    case "message_end":
      // 消息定稿（权威版本）
      break;
    case "turn_start":
    case "turn_end":
      // 一轮 assistant 响应 + 工具调用边界（turn_end 带 message 与 toolResults）
      break;
    case "tool_execution_start":
    case "tool_execution_update":
    case "tool_execution_end":
      // 工具执行生命周期（嵌套 ctx.executeTool() 调用额外带 parentToolCallId）
      break;
    case "agent_settled":
      // 完整结算信号（带 aborted: boolean）：无待执行重试/compaction/队列续跑，用于 idle 判定
      break;
    case "bash_execution_update":
      // bash 执行期间的流式输出增量
      break;
    case "queue_update":
      // steering / followUp 队列快照变化
      break;
    case "auto_retry_start":
    case "auto_retry_end":
      // provider 临时错误自动重试（注意 agent_end 的 willRetry）
      break;
  }
});
```

### 会话替换（`newSession` / `switchSession` / `fork` / `clone` / `importFromJsonl`）

`SessionManager` 只管理条目树与文件持久化，**`SessionManager` 上没有 `fork()` 或 `switchSession()` 方法**。需要替换当前会话（并重建与目标 `cwd` 绑定的服务与扩展上下文）时，使用 [`AgentSessionRuntime`](../../packages/coding-agent/src/core/agent-session-runtime.ts)（完整示例见 [`packages/coding-agent/examples/sdk/13-session-runtime.ts`](../../packages/coding-agent/examples/sdk/13-session-runtime.ts)）：

```ts
import {
  type CreateAgentSessionRuntimeFactory,
  createAgentSessionFromServices,
  createAgentSessionRuntime,
  createAgentSessionServices,
  getAgentDir,
  SessionManager,
} from "@earendil-works/pi-coding-agent";

const createRuntime: CreateAgentSessionRuntimeFactory = async ({
  cwd,
  agentDir,
  sessionManager,
  sessionStartEvent,
}) => {
  const services = await createAgentSessionServices({ cwd, agentDir });
  return {
    ...(await createAgentSessionFromServices({
      services,
      sessionManager,
      sessionStartEvent,
    })),
    services,
    diagnostics: services.diagnostics,
  };
};

const runtime = await createAgentSessionRuntime(createRuntime, {
  cwd: process.cwd(),
  agentDir: getAgentDir(),
  sessionManager: SessionManager.create(process.cwd()),
});

let unsubscribe: (() => void) | undefined;
runtime.setRebindSession(async (nextSession) => {
  unsubscribe?.();
  unsubscribe = nextSession.subscribe((event) => {
    // 会话替换后必须重新订阅到新的 runtime.session
  });
  await nextSession.bindExtensions({});
});

// 初始绑定并取走去重后的启动诊断（设置/models.json/扩展加载问题）
unsubscribe = runtime.session.subscribe(() => {});
await runtime.session.bindExtensions({});
const startupDiagnostics = runtime.takeUnreportedDiagnostics();

// 1. 新建会话
await runtime.newSession();

// 2. 从某条用户消息之前 fork 新会话（默认 position: "before"）
const forkResult = await runtime.fork(userEntryId);

// 3. 等价 RPC clone：在当前 leaf 处（position: "at"）复制整个当前分支
const leafId = runtime.session.sessionManager.getLeafId();
if (leafId) {
  await runtime.fork(leafId, { position: "at" });
}

// 4. 切换到另一个 session JSONL 文件（支持 cwdOverride）
await runtime.switchSession(otherSessionPath);

// 5. 导入外部 JSONL 文件并切换过去
await runtime.importFromJsonl("/tmp/exported.jsonl");

// 每次替换后都可增量取走新增诊断，且不会重复报告旧警告
const postSwitchDiagnostics = runtime.takeUnreportedDiagnostics();

// 进程退出前统一释放（等待正在进行的 OAuth 凭证写盘完成）
unsubscribe?.();
await runtime.dispose();
```

`SessionManager.open(path, sessionDir?, cwdOverride?)` 目录语义（v1.8.0 起）：

- 省略 `sessionDir` 时，打开文件后触发的 `newSession()` / `fork()` / `clone` 会写进**该会话 `cwd` 的默认会话目录**（`~/.pi/agent/sessions/<encoded-cwd>/`），而不是被打开文件所在的目录；如需保持写入原目录，显式传入 `sessionDir`。
- `sessionManager.getCustomSessionDir()` 返回显式配置的自定义会话目录（`--session-dir`、`PI_CODING_AGENT_SESSION_DIR` 或 `sessionDir` setting），未配置时返回 `undefined`；`sessionManager.usesDefaultSessionDir()` 直接检查 `customSessionDir === undefined`。

### 单会话操作与查询（`AgentSession`）

以下签名均与 [`packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) 一致：

```ts
// Compaction
await session.compact();                       // 手动压缩，可传 customInstructions
session.setAutoCompactionEnabled(true);        // 同步方法（无返回值，不要用 setAutoCompaction）
session.abortBranchSummary();                  // 同步取消进行中的 branch summary

// 会话元数据与查询
session.setSessionName("auth-fix");
const stats = session.getSessionStats();       // 同步返回 SessionStats（tokens、cost、消息数）
const msgs = session.messages;                 // getter：AgentMessage[]（无 getMessages() 方法）
const state = session.state;                   // getter：AgentState（无 getState() 方法）
const text = session.getLastAssistantText();   // string | undefined
const usage = session.getContextUsage();       // ContextUsage | undefined
const forkMsgs = session.getUserMessagesForForking();

// 队列
const cleared = session.clearQueue();          // 清空 steering/followUp，返回 { steering, followUp }

// 导出
const htmlPath = await session.exportToHtml("/tmp/session.html"); // 第一参是 outputPath?: string
const jsonlPath = session.exportToJsonl("/tmp/session.jsonl");    // 同步返回 string

// Bash 直接执行（被信号终止时退出码报 128+n，例如 SIGTERM 为 143）
const bashResult = await session.executeBash("npm test");

// 工具管理（getAllTools() 返回 ToolInfo[]，含各工具的 outputSchema）
const allTools = session.getAllTools();
const active = session.getActiveToolNames();
session.setActiveToolsByName(["read", "write"]);

// 模型与思考深度（默认仅当前会话生效，persist: true 才写入全局默认）
await session.setModel(nextModel, { persist: false });
session.setThinkingLevel("high", { persist: false });
session.setScopedModels([{ model: opusModel, thinkingLevel: "xhigh" }]);

// 扩展与上下文替换
session.hasExtensionHandlers("project_trust");
session.sessionManager.appendContextEdit(targetId, null); // append-only 上下文编辑/省略

// 收尾（单独使用 createAgentSession 时调用；使用 AgentSessionRuntime 时请调 await runtime.dispose()）
session.dispose();
```

### 扩展侧关键 API 与近期变更点

自建扩展宿主或编写与宿主配合的扩展时，注意以下在 [`packages/coding-agent/src/core/extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts) 中的关键接口：

- **扩展侧调模型（`ctx.modelRegistry`）**：通过 `ctx.modelRegistry.stream()` / `streamSimple()` / `complete()` / `classify()` / `generateImages()` 走 `ModelRuntime` 的请求期认证（无需手动管 API key），定义见 [`packages/coding-agent/src/core/model-registry.ts`](../../packages/coding-agent/src/core/model-registry.ts)。
- **记录外部模型用量（`pi.appendUsage(record)`，v1.8.0）**：扩展可记录会话消息本身不携带的外部用量（如子 agent 独立会话的消耗），写入 `SessionEntry` 的 `usage` 条目（`UsageRecord`：`{ kind, provider, model, usage, note? }`），计入 `getSessionStats()` 与 footer 成本，但不发送给 LLM。
- **结构化工具输出（`outputSchema`）**：工具声明 `outputSchema` 并在结果返回 `structuredContent` 供程序化调用方（如 codemode）消费；v1.9.0 起 `pi.getAllTools()` 与 `session.getAllTools()` 均上报 `ToolInfo.outputSchema`。
- **异步待就绪命名空间（`pi.registerPendingNamespace` / `pi.getPendingNamespaces`）**：声明工具仍在连接中的命名空间（如尚未连上的 MCP server，工具命名 `<namespace.name>__<tool>`），传入 `ready: Promise<unknown>`。codemode prompt 段会将其列为 connecting，脚本可直接调用并等待就绪（最长 1 分钟）。对应破坏性变更：`codemode` 工具的 `reachesTools` 返回空数组 `[]`，不再在 `tool_call` 阶段提前枚举脚本触达的工具名，延迟注册工具的扩展应改用 `pi.registerPendingNamespace()`。
- **边界事件与 `SessionEntry` 穷举**：`turn_end`（必填 `messageEntryId`/`toolResultEntryIds`）与 `agent_before_settle` 为 actionable 边界事件，返回 `{ entries, continue }` 走 `ExtensionRunner.emitBoundary()`（`emit()` 不再接受 `turn_end`）；`context` handler 不再看到 system 消息（改系统消息请订阅 `context_with_system`）；`SessionEntry` union 包含 11 种变体（含 `context_edit` 与 `usage`），做穷举 `switch` 的消费者需补齐分支（session 格式版本仍为 3）。
- **provider `TranscriptContext`**：自定义 provider 的 `StreamFunction` 接收 branded `TranscriptContext`，不再读取 `context.systemPrompt` / `context.tools`，需用 `getCurrentSystemPrompt()` / `getCurrentTools()` 从 `context.messages` 重放；`ToolCall.arguments` 与 `ToolResultMessage.details` 要求 JSON 兼容值。

## 2. RPC 路线：subprocess

### 启动 agent

```bash
pi --mode rpc --provider anthropic --model claude-sonnet-4-6
```

启动后通过 stdin 写入 JSONL 命令，从 stdout 持续读取 JSONL 响应与顶层事件。TypeScript 宿主可直接用 [`RpcClient`](../../packages/coding-agent/src/modes/rpc/rpc-client.ts)，非 JS 宿主需自行实现 LF-only JSONL 成帧。

> **有序关机语义**：关闭 stdin（EOF）或发送 `SIGTERM`/`SIGHUP` 都会启动有序关机，等待 `runtimeHost.dispose()` 及进行中的 OAuth 凭证刷新落盘。关机开始后，单次 EOF 或单个信号不会打断收尾（二次信号才立即强制退出），所以进程管理器同时关 stdin + 发 `SIGTERM` 是安全的。扩展调 `ctx.shutdown()` 在空闲时立即生效，有运行中命令或 run 时等待其结算。

### 基础调用序列

```text
-> {"id":"req-1","type":"prompt","message":"fix the failing tests in src/auth.ts"}
<- {"id":"req-1","type":"response","command":"prompt","success":true,"data":{"disposition":"started"}}
<- {"type":"agent_start"}
<- {"type":"turn_start"}
<- {"type":"message_start","message":{"role":"assistant","content":[],"stopReason":"pending"}}
<- {"type":"message_update","usage":{...},"assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"I'll start by reading the test file..."}}
<- {"type":"tool_execution_start","toolCallId":"call_1","toolName":"read","args":{"path":"test/auth.test.ts"}}
<- {"type":"tool_execution_end","toolCallId":"call_1","toolName":"read","result":{...},"isError":false,"durationMs":14}
<- {"type":"turn_end","message":{...},"toolResults":[...]}
<- {"type":"agent_end","messages":[...],"willRetry":false}
<- {"type":"agent_settled","aborted":false}
```

> **重要**：
> 1. stdout 上的会话事件是**顶层 JSON 对象**（`type` 直接是 `"message_update"`、`"agent_settled"` 等），**没有** `{"type":"event","event":...}` 外层包装，也**没有** `{"type":"ended"}` 记录。
> 2. 检查 `prompt` 应答中的 `data.disposition`：`"started"` 表示新 run 启动、`"queued"` 表示已并入当前 run，`"handled"` 表示已被扩展命令或 `input` handler 消费（此时**不会**触发 `agent_settled`，不要死等）。
> 3. wire 上的 `message_update` 只带 `usage` 与 delta（`assistantMessageEvent`），无累积 `message`/`partial` 快照；实时 UI 需在 `message_start` 与 `message_end` 之间自行拼装（详见 [`04-event-model.md`](04-event-model.md)）。

### 调整方向（`steer`）、`follow_up`、`abort`、`clear_queue`

```json
{"type":"steer","message":"use vitest, not jest"}
{"type":"follow_up","message":"also add tests for the edge case"}
{"type":"clear_queue"}
{"type":"abort"}
```

- `steer` 在当前 assistant turn 及其工具完成后、下一次模型请求前注入。
- `follow_up` 在当前 run 无更多工具与 steering 时续跑。
- `clear_queue` 清空待处理队列并返回 `data: { steering: string[], followUp: string[] }`（适合交互宿主在按 Esc 时先清队列还原编辑器文本再 `abort`）。

### 状态与模型管理

```json
{"id":"req-1","type":"get_state"}
{"id":"req-2","type":"get_available_models"}
{"type":"set_model","provider":"openai","modelId":"gpt-6-sol"}
{"type":"cycle_model"}
{"type":"set_thinking_level","level":"high"}
{"type":"cycle_thinking_level"}
{"type":"get_available_thinking_levels"}
```

- `get_state` 返回 `data: RpcSessionState`（含 `model`、`thinkingLevel`、`isStreaming`、`isCompacting`、`steeringMode`、`followUpMode`、`sessionFile`、`sessionId`、`sessionName`、`autoCompactionEnabled`、`messageCount`、`pendingMessageCount`）。
- `get_available_models` 返回 `data: { models: Model[] }`；`get_available_thinking_levels` 返回 `data: { levels: ThinkingLevel[] }`。
- RPC 的 `set_model` / `set_thinking_level` **仅作用于当前 session，不修改全局默认设置**；思考深度默认解析顺序为 `modelThinkingLevels`（per-model 覆盖）→ 全局默认。

### compaction、session 树与 bash

```json
{"type":"compact","customInstructions":"focus on the auth module changes"}
{"type":"set_auto_compaction","enabled":true}

{"type":"new_session","parentSession":"path/to/session"}
{"type":"fork","entryId":"entry_abc123"}
{"type":"clone"}
{"type":"switch_session","sessionPath":"path/to/other"}
{"type":"set_session_name","name":"auth-fix"}
{"type":"get_session_stats"}
{"type":"export_html","outputPath":"/tmp/session.html"}
{"type":"get_messages"}
{"type":"get_last_assistant_text"}
{"type":"get_fork_messages"}
{"type":"get_entries","since":"entry_abc123"}
{"type":"get_tree"}
{"type":"get_commands"}

{"id":"bash-1","type":"bash","command":"npm test","excludeFromContext":false}
{"type":"abort_bash"}

{"type":"set_steering_mode","mode":"one-at-a-time"}
{"type":"set_follow_up_mode","mode":"all"}
{"type":"set_auto_retry","enabled":true}
{"type":"abort_retry"}
```

- RPC 没有 `export_to_jsonl` 命令（JSONL 导出仅在 SDK 侧：`session.exportToJsonl()`）。
- `bash` 命令若带有 `id`，其流式 `bash_execution_update` 事件也会回显相同的 `id` 以便关联；完成后的 `BashResult` 放在 `response.data` 中。
- `get_entries` 返回的 entries 可能包含 `context_edit` 与 `usage` 等全部 11 种 `SessionEntry` 类型。

## 3. 完成判断与状态机

- **SDK**：对单个被接受的 run，`await session.prompt()` 在 run 完成（含自动重试）后 resolve；若需在并发排队、compaction 或扩展延续场景下等待彻底空闲，使用 `await session.waitForIdle()` 或监听 `agent_settled` 事件。`agent_end` 带 `willRetry`，为 `true` 时表示还会继续自动重试。
- **RPC**：发送 `prompt` 后先检查 `response.data.disposition`；非 `"handled"` 时，以顶层 `{"type":"agent_settled",...}` 作为最终 idle 信号（`RpcClient.waitForIdle()` 与 `promptAndWait()` 即基于它实现）。

```mermaid
stateDiagram-v2
  [*] --> Session: createAgentSession / pi --mode rpc
  Session --> Listening: subscribe / 读 stdout
  Listening --> Running: prompt / steer / follow_up
  Running --> Steer: steer (while running)
  Steer --> Running: steer processed
  Running --> Compact: compact triggered
  Compact --> Running: compaction done
  Running --> Idle: agent_settled
  Idle --> Running: prompt / follow_up
  Idle --> [*]
```

## JSONL 成帧注意事项

跨语言实现 RPC client 时记住四条硬规则：

- **只用 LF (`\n`) 分割记录**（读入时可剥离前置 `\r`）。绝不使用会把 `U+2028`/`U+2029` 当换行的通用行读取器（如 Node `readline` 或 Python `str.splitlines()`）。
- **每条命令与每条响应各占一行**。JSON 字符串内部的换行已被转义为 `\n`，不会破坏成帧。
- **无长度前缀**，协议是纯 JSONL；诊断信息走 stderr，不污染 stdout。
- **持续消费 stdout**：pi 遵守 stdout 背压，读端停读会导致子进程阻塞。

参考实现：[`packages/coding-agent/src/modes/rpc/jsonl.ts`](../../packages/coding-agent/src/modes/rpc/jsonl.ts)、[`packages/coding-agent/docs/rpc.md`](../../packages/coding-agent/docs/rpc.md)。

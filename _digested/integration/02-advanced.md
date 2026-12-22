# 02 进阶：架构、协议和设计原理

把 SDK 或 RPC 跑通并不难，难的是上线后踩到**默认装配差异与边界契约**：为什么直接调 `createAgentSession()` 没有 `codemode` 或 `mcp`？为什么 RPC 解析器不能用 Node `readline`？为什么权限拦截没有内建 HTTP 审批端点？

这张图把 Track 1 宿主的依赖注入、CLI 与 SDK 的内置扩展挂载差异、运行期治理和有序关机放在同一屏，帮你先把边界对齐。

![高阶宿主装配：多会话生命周期、注入点与内置扩展挂载差异](figures/integration-advanced-lifecycle.svg)

## 先记住四条设计判断

- **library-first 是刻意取舍**：Track 1 把状态与生命周期交给宿主（零序列化、好断点、可嵌 IDE/Electron），代价是没有内建 HTTP server 与多租户认证；跨语言与隔离由 RPC 子进程补齐。
- **JSONL 协议必须按 LF-only 成帧**：刻意不用 Node `readline`（会把 JSON 字符串内合法的 `U+2028` / `U+2029` 当换行），stdout 只放四类顶层记录并遵守背压，诊断全走 stderr。
- **权限是 hook-based，不是内置弹窗**：内核层 `beforeToolCall` / `afterToolCall`、扩展层 `tool_call`（`user_bash` fail-closed）、Durable 层 `beforeTool` 可持久挂起等待 `harness.signal()`。
- **SDK 与 CLI 的默认扩展与关机语义要显式对齐**：CLI 默认挂载 `codemode`/`tool_search`/`mcp`/`llama`，SDK 需手动注册并 `bindExtensions({})`；关机优先走 stdin EOF / `SIGTERM` / `runtime.dispose()` 以等待 OAuth 刷新落盘。

---

## 深水区：12 包分层、33 个 RPC 命令与权限模型

## 前提

读完 [`01-start-here.md`](01-start-here.md)，你已经知道 pi-mono 提供 Track 1（`pi-coding-agent` SDK / RPC）与 Track 2（`pi-durable` + `pi-env` + `chord` v2）两条嵌入路线。本文讲它**为什么**这样分层，以及 RPC 协议、远程执行与权限模型的设计取舍。

## 12 包分层与两条轨道（从集成视角看）

pi-mono 的 `packages/` 共 **12** 个包（**11** 个公开 npm 包 + 私有 `packages/evals`）。从外部集成视角看，它们分成两条彼此解耦的架构栈：

- **Track 1（单会话 / 轻量嵌入）**：三层核心包 + 配套包（`pi-tui`、`pi-mcp`、`pi-codemode`、`pi-schema`、`pi-telemetry`）。注意 **`packages/coding-agent` 不依赖 `pi-durable` 或 `chord`**。
- **Track 2（持久化 / 远程执行 / 多进程应用）**：`chord` v2（仅依赖 `pi-schema` + `pi-telemetry`）+ `pi-durable`（持久会话 harness 与 5 种存储后端，接管原已删除的 `session-backends` 与早期 `pi-agent-core` experimental harness）+ `pi-env`（跨平台 Rust 远程执行守护进程与 `RemoteExecutionEnv`），驱动 `apps/p2` 与 `apps/roam`。

Track 1 的三层核心包结构：

```text
+--------------------------------------+
| pi-coding-agent                      |  <- 完整产品层：SDK、RPC、工具、扩展、TUI
| @earendil-works/pi-coding-agent      |     Track 1 的默认集成入口
| packages/coding-agent/src/core/      |
|                                      |
| +----------------------------------+ |
| | pi-agent-core                    | |  <- 最小 Agent 循环内核：Agent、agentLoop、钩子
| | @earendil-works/pi-agent-core    | |     只想要纯循环逻辑时选用
| | packages/agent/src/              | |
| |                                  | |
| | +------------------------------+ | |
| | | pi-ai                        | | |  <- LLM 抽象层：provider、stream、catalog、auth
| | | @earendil-works/pi-ai        | | |     一般不单独集成
| | | packages/ai/src/             | | |
| | +------------------------------+ | |
| +----------------------------------+ |
+--------------------------------------+
```

### 各层的集成价值

| 层 | 集成入口 | 你会得到什么 | 你不会得到什么 |
|---|---|---|---|
| `pi-ai` | `streamSimple()` / `createModels()` | 统一 LLM provider、流式响应、分类与图像生成协议、OAuth/认证 | 工具执行、session、权限 |
| `pi-agent-core` | `Agent` class、`agentLoop` / `runAgentLoop` | 最小化 LLM + 工具循环、消息与工具前后钩子（exports 仅 `.`；无 session、无 compaction、无 harness） | 内置工具定义、扩展系统、session 持久化、compaction |
| `pi-coding-agent` | `createAgentSession()` / `createAgentSessionRuntime()` / RPC | 8 个内置工具（read/bash/edit/write/grep/find/ls/powershell，默认激活前 4 个）、扩展系统、MCP/codemode 扩展、JSONL session 树、bash 安全执行 | 内建 HTTP server、多租户认证、跨进程热重载插件宿主 |
| `pi-durable` + `pi-env` + `chord` v2（Track 2） | `Harness.open()`、`RemoteExecutionEnv`、`createHost()` | 事务化持久会话、可挂起/可恢复任务状态机、SSH/relay 远程执行、多进程对象与热重载插件运行时 | 与 `pi-coding-agent` 扩展 API 不通用（两套独立扩展模型） |

> **同名工厂警示**：`pi-coding-agent` 导出的 `createPowerShellTool()`（[`packages/coding-agent/src/core/tools/powershell.ts`](../../packages/coding-agent/src/core/tools/powershell.ts)）面向 Windows，基于 bash 工具定义并自带 UTF-8 输出 shim；`pi-durable` 另有同名 `createPowerShellTool()`（[`packages/durable/src/tools/bash.ts`](../../packages/durable/src/tools/bash.ts)），跨平台以 argv exec 直接启动 `pwsh`（缺席时回退 Windows PowerShell）而不经过 shell 解析。同时使用两套 SDK 时注意区分来源。

Track 1 第一版集成建议直接用 `pi-coding-agent`。只有在你已经有一套自己的工具与持久层、只想要纯循环逻辑时，才退到 `pi-agent-core`。

## 为什么 Track 1 是 library-first 而不是 server-first

OpenCode 选择了 server-first（`opencode serve` + HTTP/SSE），`pi-coding-agent` 选择了 library-first。这是两种不同的产品边界取舍：

| 考量 | server-first | library-first（Track 1） |
|---|---|---|
| 跨语言支持 | HTTP 天然跨语言 | 经 JSONL RPC 子进程跨语言 |
| 宿主集成深度 | 通过网络调用，进程隔离 | 直接对象调用，零序列化开销 |
| 状态管理 | Server 持有状态，宿主经 REST/SSE 同步 | 宿主持有 `AgentSession` / `AgentSessionRuntime` 对象 |
| 多进程 | 天然支持多个 client 连接同一 server | 单实例归宿主管，多实例由宿主或 Track 2（Chord v2）管理 |
| 资源占用 | 常驻服务进程 | 宿主进程内运行，或按需 spawn |
| 调试 | 查 server 日志 | 直接在宿主调试器里断点 |

library-first 使 `pi-coding-agent` 特别适合：

- **IDE 插件**：agent 跑在编辑器的 Node 扩展进程里，直接共享工作区感知。
- **Electron/Tauri App**：agent 跑在主进程或后台 worker 里，前端通过 IPC 通信。
- **本地脚本与测试 harness**：直接 `import` 调用，无需管理独立守护进程端口。

如果需要跨语言或进程隔离，用 RPC 子进程模式（`pi --mode rpc`）即可获得等价边界。

## RPC 协议设计

RPC 协议类型定义在 [`packages/coding-agent/src/modes/rpc/rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts)，服务端循环在 [`packages/coding-agent/src/modes/rpc/rpc-mode.ts`](../../packages/coding-agent/src/modes/rpc/rpc-mode.ts)，TypeScript 客户端封装在 [`packages/coding-agent/src/modes/rpc/rpc-client.ts`](../../packages/coding-agent/src/modes/rpc/rpc-client.ts)。

成帧逻辑在 [`packages/coding-agent/src/modes/rpc/jsonl.ts`](../../packages/coding-agent/src/modes/rpc/jsonl.ts)，采用**严格 JSONL（LF-only）**——每条记录以 `\n` 结尾（读入时容忍可选前置 `\r`）。它**故意不使用 Node `readline`**：`readline` 会把 `U+2028` / `U+2029` 当作换行符，而它们在 JSON 字符串内是合法字符。

### 33 个 RPC 命令

`RpcCommand` union（`rpc-types.ts`）包含 **33** 个 stdin 命令：

| 分类 | 命令 | 说明 |
|---|---|---|
| **Prompting** | `prompt` | 提交用户输入，可附带 `images` 与 `streamingBehavior: "steer" \| "followUp"`；返回 `{ disposition: "started" \| "queued" \| "handled" }` |
| | `steer` | 运行中注入 steering 消息，返回 `{ disposition: "queued" \| "handled" }` |
| | `follow_up` | 排队 follow-up 消息，返回 `{ disposition: "queued" \| "handled" }` |
| | `abort` | 取消当前运行并等待 idle |
| | `clear_queue` | 清空 steering/followUp 队列，返回 `{ steering, followUp }`（Esc 还原编辑器输入模式） |
| | `new_session` | 创建新 session，可指定 `parentSession` |
| **State** | `get_state` | 获取 `RpcSessionState` 快照 |
| **Model** | `set_model` | 切换 `provider` 与 `modelId`（仅本次 session 生效，不修改全局默认） |
| | `cycle_model` | 循环切换可用模型 |
| | `get_available_models` | 列出可用模型（返回 `{ models }`） |
| **Thinking** | `set_thinking_level` | 设置思考深度（仅本次 session 生效，不修改全局默认） |
| | `cycle_thinking_level` | 循环切换思考深度 |
| | `get_available_thinking_levels` | 列出当前模型支持的思考深度（返回 `{ levels }`） |
| **Queue** | `set_steering_mode` | 切换 steering 队列模式（`"all" \| "one-at-a-time"`） |
| | `set_follow_up_mode` | 切换 follow-up 队列模式（`"all" \| "one-at-a-time"`） |
| **Compaction** | `compact` | 手动触发 compaction，可带 `customInstructions` |
| | `set_auto_compaction` | 开关自动 compaction |
| **Retry** | `set_auto_retry` | 开关自动重试 |
| | `abort_retry` | 取消自动重试 |
| **Bash** | `bash` | 直接执行 shell 命令，支持 `excludeFromContext` |
| | `abort_bash` | 取消正在运行的 bash |
| **Session** | `get_session_stats` | 获取 session 统计（tokens、cost、消息数） |
| | `export_html` | 导出 session 为 HTML（返回 `{ path }`） |
| | `switch_session` | 切换到指定 session 文件 |
| | `fork` | 从指定用户消息 `entryId` 之前 fork 新分支 |
| | `clone` | 从当前 `leafId` 复制分支为新 session |
| | `get_fork_messages` | 列出可 fork 的用户消息 |
| | `get_entries` | 按 append 序返回 session entries（支持 `since` 增量拉取） |
| | `get_tree` | 返回 session entry 树与 `leafId` |
| | `get_last_assistant_text` | 获取最后一条 assistant 文本 |
| | `set_session_name` | 设置 session 显示名 |
| **Messages** | `get_messages` | 获取当前 `AgentMessage[]` 列表 |
| **Commands** | `get_commands` | 列出可用 slash command（`extension` / `prompt` / `skill`） |

此外 stdin 还接受 `extension_ui_response` 记录，用于回应扩展发起的阻塞式 UI 对话框请求（`select`/`confirm`/`input`/`editor`）。

### 命令与输出格式

stdin 每条命令是一个 JSON 对象，可选 `id` 用于异步请求-响应关联：

```json
{"id":"req-1","type":"prompt","message":"fix the failing tests","images":[]}
{"type":"steer","message":"use vitest instead of jest"}
{"id":"req-2","type":"get_state"}
```

stdout 上共有四类顶层 JSONL 记录（注意：**会话事件直接作为顶层对象输出，没有 `{"type":"event",...}` 外层包装**）：

```json
{"id":"req-1","type":"response","command":"prompt","success":true,"data":{"disposition":"started"}}
{"id":"req-2","type":"response","command":"get_state","success":true,"data":{"thinkingLevel":"medium","isStreaming":true,"sessionId":"..."}}
{"type":"message_update","usage":{"input":100,"output":12,"cacheRead":0,"cacheWrite":0,"totalTokens":112,"cost":{"input":0,"output":0,"cacheRead":0,"cacheWrite":0,"total":0}},"assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"..."}}
{"type":"tool_execution_start","toolCallId":"call_1","toolName":"edit","args":{}}
{"type":"agent_settled","aborted":false}
```

- **`response`**：对命令的应答——`{ id?, type: "response", command, success: true, data? }` 或 `{ id?, type: "response", command, success: false, error }`（定义见 `RpcResponse`）。数据在 `data` 字段，不存在 `payload` 字段。JSON 解析失败返回 `command: "parse"` 的错误应答。
- **会话事件（`JsonAgentSessionEvent`）**：`rpc-mode.ts` 通过 `session.subscribe((event) => output(toJsonEvent(event)))` 直接写到 stdout。`toJsonEvent()`（[`modes/json-event.ts`](../../packages/coding-agent/src/modes/json-event.ts)）剥离 `message_update` 的累积 `message` 与 `partial` 快照，只保留 `usage` 与单个 delta（并为 `toolcall_start` 补充 `id` 与 `toolName`）；其余事件原样顶层输出（`agent_start`、`turn_start`、`tool_execution_*`、`message_end`、`agent_end`、`agent_settled`、`compaction_*`、`auto_retry_*`、`queue_update`、`bash_execution_update` 等）。
- **`extension_ui_request`**：扩展请求宿主展示对话框或更新 UI 状态（`select`/`confirm`/`input`/`editor`/`notify`/`setStatus`/`setWidget`/`setTitle`/`set_editor_text`）。
- **`extension_error`**：扩展回调运行出错时的诊断记录（`{ type: "extension_error", extensionPath, event, error }`）。
- **无 `ended` 顶级消息**：一轮 run 彻底结束的信号是顶层 `{"type":"agent_settled","aborted":...}`；若 `prompt` 应答的 `data.disposition` 为 `"handled"`，表示已被扩展命令或 `input` handler 消化，不会启动 run，也不要等待 `agent_settled`。

### 运行时关键语义备注

- **输入管线一致性**：`steer` 与 `follow_up` 同样经过扩展的 `input` 事件管线（支持 transform 与 handled 消费），不再绕过扩展。
- **`user_bash` fail-closed**：扩展 `user_bash` handler 抛错或返回非法值时命令直接中止（不回退本地执行、不继续调用后续 handler），仅返回 `undefined` 才放行。
- **有序关机**：关闭 stdin EOF，或发送 `SIGTERM`/`SIGHUP` 都会启动有序关机（等待 `runtimeHost.dispose()` 及进行中的 OAuth token 刷新落盘）。关机已启动后，单次 EOF 或单个信号不会打断收尾，二次信号才立即强制退出；扩展调用 `ctx.shutdown()` 在空闲时立即生效，运行中则等待当前命令/run 结算。
- **stdout 背压与诊断分流**：stdout 仅承载协议 JSONL 并遵守背压，诊断与未上报警告写入 stderr（客户端必须持续消费 stdout 且不要把 stderr 当协议解析）。

## 远程执行与多进程应用形态

### 已删除的历史路径

早先版本中存在过两条现已删除的路线，不要再引用：

1. **纯前端 web-ui**（浏览器直连 provider）：v0.83.0 前已移除。
2. **`protocol` / `client` / `server` CBOR 远程三件套与 `coding-agent/src/experimental` 远程原型**：原协议三包及实验性 services/durable/mini 代码均已于 v1.2.0 整体删除，不在当前仓库中。

### 当前有效方案

按场景区分两条路线：

1. **Track 1（自建薄服务层）**：
   - 在 Node/Bun server 内用 SDK 创建并管理 `AgentSession` / `AgentSessionRuntime`，对外暴露你自己的 HTTP/WS API；或
   - 由服务端管理多个 `pi --mode rpc` 子进程（适合隔离与多语言后端）。
2. **Track 2（官方远程执行与多进程应用栈）**：
   - **远程工作区执行**：[`@earendil-works/pi-env`](../../packages/env/README.md) 提供轻量 Rust 守护进程 `pi-env` 与 TypeScript 端 `RemoteExecutionEnv`，通过 SSH 或自定义字节流 relay 在远端 Linux/macOS/Android/Windows 上执行文件操作、命令、`listFiles`、持久 PTY 终端与子进程管道（`openProcess`），而 Durable worker、存储与凭证留在本地。
   - **多进程服务端与插件化前端**：[`@earendil-works/pi-durable`](../../packages/durable/README.md)（`Harness.open`）叠加 [`@earendil-works/chord`](../../packages/chord/README.md) v2（`/http`、`/workers`、`/plugins`、`/app`、`/surfaces`、`/web`、`/react`），构成 `apps/roam`（"one Pi per person"）的完整后端、按 session 隔离的 worker 进程与热重载 Web/TUI 客户端栈。

## 权限模型：hook-based 而非交互弹窗

pi-mono 的权限模型和 OpenCode 有根本差异：

- **OpenCode**：Agent 遇到敏感操作时经 SSE 发出 `permission.asked`，宿主通过 `/permission/:id/reply` 回复。
- **pi-mono**：权限通过 **hook 函数** 实现，循环内核本身不包含内置交互式权限弹窗。

具体落在三层：

- **内核层（`pi-agent-core`）**：[`packages/agent/src/types.ts`](../../packages/agent/src/types.ts) 的 `AgentLoopConfig` 提供 `beforeToolCall`（参数校验后、执行前；返回 `{ block: true, reason?, terminate? }` 阻断并生成 error tool result，整批均设 `terminate: true` 时提前结束本轮）与 `afterToolCall`（执行后、`tool_execution_end` 发出前；可覆写 `content` / `details` / `structuredContent` / `isError` / `usage` / `terminate`）。
- **产品扩展层（`pi-coding-agent`）**：扩展订阅 `tool_call` / `tool_result` 事件，可在 `tool_call` 中阻断、就地修改 `event.input` 或结合宿主 UI 弹窗（如 `ctx.ui.confirm()`，支持 `blockedKind`）实现审批。
- **Track 2 持久层（`pi-durable`）**：`ToolTask` 的 `beforeTool` hook 除了直接 `{ block }`，还可返回 `{ kind: "sleep", signals, until? }` 将工具调用持久挂起，不占用进程，等待外部经 `harness.signal()` 送回审批结果后自动唤醒。

## 内部 harness vs 外部 harness

| 维度 | 内部 harness | 外部 harness |
|---|---|---|
| **位置** | Track 1：`packages/coding-agent/src/core/extensions/`；Track 2：`packages/durable/src/harness/` | 你的产品代码 |
| **角色** | 让扩展、Skill、工具与系统提示词进入 Agent 循环 | 让宿主系统驱动 Agent、消费事件、渲染 UI 与管理生命周期 |
| **接口** | `ExtensionAPI`、`ToolDefinition`（Track 1）；Durable `Harness`、`defineExtension`/`defineTool`/`defineTask`（Track 2） | `createAgentSession()`、`AgentSessionRuntime`、`RpcClient`（Track 1）；`Harness.open()`、`WatchHandle`（Track 2） |

外部 harness 不直接操作 `ExtensionRunner` 内部状态，而是通过 SDK、RPC 或公开扩展工厂接入。

## 源码阅读路线

1. SDK 工厂 → [`packages/coding-agent/src/core/sdk.ts`](../../packages/coding-agent/src/core/sdk.ts)
2. 会话运行时与替换 → [`packages/coding-agent/src/core/agent-session-runtime.ts`](../../packages/coding-agent/src/core/agent-session-runtime.ts)
3. AgentSession 编排器 → [`packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)
4. RPC 协议与服务端/客户端 → [`packages/coding-agent/src/modes/rpc/rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts)、[`rpc-mode.ts`](../../packages/coding-agent/src/modes/rpc/rpc-mode.ts)、[`rpc-client.ts`](../../packages/coding-agent/src/modes/rpc/rpc-client.ts)
5. JSON 事件裁剪 → [`packages/coding-agent/src/modes/json-event.ts`](../../packages/coding-agent/src/modes/json-event.ts)
6. 循环内核与工具钩子 → [`packages/agent/src/agent-loop.ts`](../../packages/agent/src/agent-loop.ts)、[`packages/agent/src/types.ts`](../../packages/agent/src/types.ts)
7. Track 2 持久 Harness、远程环境与 Chord v2 → [`packages/durable/src/harness/harness.ts`](../../packages/durable/src/harness/harness.ts)、[`packages/env/README.md`](../../packages/env/README.md)、[`packages/chord/README.md`](../../packages/chord/README.md)

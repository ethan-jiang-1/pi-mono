# 01 Start Here：先判断能不能接

很多宿主一上来就去找“pi 的 HTTP server 端口”或“怎么遥控 TUI 面板”，结果在错误的抽象层兜圈。`pi-coding-agent` 是 **library-first** 的单会话引擎，没有 `opencode serve` 等价物；真正的第一步是沿着“持久化 / 远程 → 交互生命周期 → 语言与隔离”三步选对轨道。

![宿主选型决策树：SDK、RPC 还是 Track 2](figures/integration-start-decision.svg)

## 先记住四条核心判断

- **能无 TUI 接入，但路线分两条**：Track 1（`@earendil-works/pi-coding-agent` SDK / RPC）覆盖本地单会话；Track 2（`pi-durable` + `pi-env` + `chord` v2）覆盖崩溃续跑、SSH/relay 远程工作区与多进程插件应用。
- **JS/TS 首选 SDK 同进程，跨语言或隔离选 RPC 子进程**：SDK 直接对象调用零序列化；RPC 通过 stdin/stdout 的严格 LF-only JSONL 协议暴露 33 个命令。
- **不要追求 TUI parity**：runtime 负责 agent 循环、工具、compaction 与扩展；快捷键、dialog、picker、布局与权限弹窗由宿主自己承接。
- **Web 界面有三条有效路线**：Track 1 + 自建 HTTP/WS 后端、Track 2（`chord/http` + surfaces，参考 `apps/roam`），或仅用 `pi-ai` + `pi-agent-core` 纯浏览器直连（无本地 fs/shell）。

---

## 深水区：包分层、最小示例与选型细节

## 先给结论

pi-mono 可以无 TUI 接入。选型先区分**两条现代嵌入轨道**：

1. **Track 1（单会话 / 轻量嵌入）**：`@earendil-works/pi-coding-agent`
   - **SDK in-process**（推荐 JS/TS 宿主）：直接 `import { createAgentSession }`（或需要切换/fork 会话时用 `createAgentSessionRuntime`），在同一个 Node/Bun 进程中管理 session。
   - **RPC subprocess**（跨语言或隔离需求）：spawn `pi --mode rpc`，通过 stdin/stdout 的严格 JSONL 协议通信（33 个命令）。
2. **Track 2（持久化 / 远程执行 / 多进程应用）**：`@earendil-works/pi-durable`（`Harness.open()`）+ `@earendil-works/pi-env`（`RemoteExecutionEnv`）+ `@earendil-works/chord` v2（多进程对象、热重载插件与 Web/TUI surface 运行时，驱动 `apps/roam`）。

Track 1 的两条接线方式都绕过终端 TUI，直接复用 `pi-coding-agent` 背后的 agent runtime：session、message、tool loop、permission hook、compaction、fork/switch、MCP/codemode 和事件流。

`pi-coding-agent` **没有内建 HTTP server**，源码里没有 `opencode serve` 等价物。如果你在 Track 1 上需要 HTTP 暴露，需要自己在进程外包一层（Electron/Tauri 后端、Express/Fastify wrapper 等）；如果你需要多进程、持久任务状态机与 Web/TUI surface，请评估 Track 2（见 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md)、[`../architecture-next/chord.md`](../architecture-next/chord.md) 与 [`../architecture-next/apps-p2-p3.md`](../architecture-next/apps-p2-p3.md)）。

## 你真正接到的是什么

pi-mono 的 `packages/` 由 **12** 个包组成（**11** 个公开 npm 包 + 1 个私有包 `packages/evals`）。在依赖关系上，Track 1 与 Track 2 彼此清晰解耦：

- **Track 1 核心栈**（`packages/coding-agent` **不依赖** `pi-durable` 或 `chord`）：

```text
pi-ai             <- 纯 LLM 抽象层（@earendil-works/pi-ai），一般不单独集成
pi-agent-core     <- 最小 Agent 循环内核（@earendil-works/pi-agent-core），只想要循环逻辑时选用
pi-coding-agent   <- 完整单会话产品层（@earendil-works/pi-coding-agent）：SDK、RPC、工具、扩展、TUI
```

  配套包：`pi-tui`（自研差分终端 UI）、`pi-mcp`（MCP 客户端）、`pi-codemode`（QuickJS 沙箱脚本执行）、`pi-schema`（JSON Schema 构建与校验）、`pi-telemetry`（遥测抽象）。

- **Track 2 核心栈**：`@earendil-works/chord`（仅依赖 `pi-schema` + `pi-telemetry`）+ `@earendil-works/pi-durable`（基于 `pi-ai` + `chord` 的持久会话 harness）+ `@earendil-works/pi-env`（基于 Rust daemon 的远程执行环境），共同支撑 `apps/p2` 与 `apps/roam`。

第一版接入通常直接面对 `pi-coding-agent`，核心入口如下：

- **SDK**：[`packages/coding-agent/src/core/sdk.ts`](../../packages/coding-agent/src/core/sdk.ts) — `createAgentSession()` 工厂。
- **AgentSessionRuntime**：[`packages/coding-agent/src/core/agent-session-runtime.ts`](../../packages/coding-agent/src/core/agent-session-runtime.ts) — 负责 `newSession()` / `switchSession()` / `fork()` / `importFromJsonl()` 与诊断去重。
- **AgentSession**：[`packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) — 单会话编排器，封装 prompt、compaction、bash、event 订阅与工具切换。
- **RPC**：[`packages/coding-agent/src/modes/rpc/rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) — 33 个命令（`RpcCommand` union）的严格 JSONL 协议。
- **SessionManager**：[`packages/coding-agent/src/core/session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts) — JSONL v3 持久化与 session 树管理。

> **runtime 能力提示**：`pi-coding-agent` 内建 prompt cache warming（`cacheWarming` 默认 `idle`，扩展可经 `cache_warming_decision` 干预）、MCP 客户端（含 `2026-07-28` stateless revision）、codemode 沙箱与 pending namespaces、per-model compaction budgets（`compaction.modelOverrides`）及 `compat.allowedFallbackModels`。注意 CLI 默认挂载 `codemode`/`tool_search`/`mcp` 内置扩展，而 SDK 会话需按需在 `DefaultResourceLoader` 中显式注册并调用 `session.bindExtensions()`（见 [`03-runtime-api.md`](03-runtime-api.md)）。

## 第一版接入应该怎么想

把 `pi-coding-agent` 当成一个可嵌入的 agent engine：

### SDK 路线（JS/TS）

```ts
import { createAgentSession } from "@earendil-works/pi-coding-agent";

// 1. 创建 session（返回 { session, extensionsResult, modelFallbackMessage? }，需解构）
const { session } = await createAgentSession({
  cwd: "/path/to/project",
  model: myModel,           // 从 @earendil-works/pi-ai 获取的 Model 对象
  thinkingLevel: "medium",
});

// 2. 在发 prompt 前订阅事件，避免漏掉快速完成的流
const unsubscribe = session.subscribe((event) => {
  // message_start / message_update / message_end, tool_execution_*, turn_start / turn_end, agent_settled ...
});

try {
  // 3. 发送 prompt：被接受并启动 run 时，Promise 在该 run 完成（含自动重试）后 resolve
  await session.prompt("fix the failing tests");

  // 4. 在流式运行中排队后续输入，或 idle 后继续发起下一轮
  await session.prompt("also add tests for the edge case");
} finally {
  unsubscribe();
  session.dispose();
}
```

### RPC 路线（跨语言或子进程）

```bash
# 启动（源码构建产物或全局安装后的 pi 命令）
pi --mode rpc --no-session
```

通过 stdin 发送 JSONL 命令：

```json
{"id":"req-1","type":"prompt","message":"fix the failing tests"}
{"type":"steer","message":"use a different approach"}
{"type":"abort"}
{"id":"req-2","type":"get_state"}
```

从 stdout 读取 JSONL 记录（命令应答为 `type: "response"`，会话事件为**顶层 JSON 对象**，没有外层 `event` 包装）：

```json
{"id":"req-1","type":"response","command":"prompt","success":true,"data":{"disposition":"started"}}
{"type":"message_update","usage":{"input":100,"output":5,"cacheRead":0,"cacheWrite":0,"totalTokens":105,"cost":{"input":0,"output":0,"cacheRead":0,"cacheWrite":0,"total":0}},"assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"..."}}
{"type":"agent_settled","aborted":false}
```

## 最小闭环

无论 SDK 还是 RPC，一个最小闭环是：

1. 创建 session（SDK：`createAgentSession`；RPC：进程启动自带默认会话，切换新会话用 `new_session`）。
2. 订阅事件（SDK：`session.subscribe(listener)`；RPC：持续读取 stdout JSONL 行）。
3. 发送 prompt（SDK：`session.prompt()`；RPC：`{"type":"prompt",...}`，检查应答里的 `data.disposition`，若为 `"handled"` 说明已被扩展消费、不会启动 run）。
4. 处理事件（`message_start`/`message_update`/`message_end`、`tool_execution_*`、`turn_start`/`turn_end`）。
5. 等到 session 完全安静（SDK：`await session.prompt()` / `session.waitForIdle()` 或 `agent_settled` 事件；RPC：收到顶层 `{"type":"agent_settled",...}`）。

## 什么时候用 SDK，什么时候用 RPC，什么时候看 Track 2

| 场景 | 推荐 |
|---|---|
| Node/Bun 宿主，需要直接对象交互 | Track 1 SDK |
| Electron/Tauri 后端、IDE 插件（VS Code / JetBrains） | Track 1 SDK |
| 测试 harness | Track 1 SDK |
| 非 JS/TS 语言（Python、Go、Rust 等） | Track 1 RPC |
| 需要进程隔离、本地 supervisor 管理多个独立实例、CI pipeline | Track 1 RPC |
| 需要崩溃可恢复的长任务、远程 SSH 工作区、多进程插件与 Web/TUI 应用 | Track 2（Durable + pi-env + Chord v2） |

## 什么时候用 CLI

如果只需要一次性执行任务，不需要长期持有 UI 状态：

```bash
pi -p "fix the failing tests"
```

CLI 入口在 [`packages/coding-agent/src/main.ts`](../../packages/coding-agent/src/main.ts)，根据参数路由到 interactive（自研差分终端 UI `@earendil-works/pi-tui`）、print（流式文本）、json（单次 JSONL 事件流）或 rpc（双向 JSONL 子进程）模式。

## 不要一开始就追求 TUI parity

TUI 是一个客户端，拥有自己的快捷键、dialog、picker、布局与 theme。它基于自研的 `@earendil-works/pi-tui` 消费同一套 runtime，源码在 [`packages/coding-agent/src/modes/interactive/`](../../packages/coding-agent/src/modes/interactive/)。

宿主 App 不应期待 pi-mono 自动暴露完整 TUI 行为。更合理的边界是：

- pi-mono runtime 负责 agent 能力（循环、工具、模型调用、session 管理）。
- 宿主 App 负责自己的 UI、权限弹窗、任务状态、重连策略和产品工作流。

## 如果你的产品需要 Web 界面

pi-mono 早期曾有一个纯前端 web-ui 包（已在 v0.83.0 前移除），后来也做过实验性的 protocol/client/server 远程栈（已在 v1.2.0 整体删除）。当前搭建 Web 界面的有效路线有三条：

1. **Track 1 + 自建后端**：在 Node/Bun server 中用 SDK 创建 `AgentSession`（或管理 RPC 子进程），通过 HTTP/WebSocket 推给前端。
2. **Track 2 多进程框架**：直接使用 `@earendil-works/pi-durable` + `@earendil-works/pi-env` + `@earendil-works/chord` v2（`/http`、`/workers`、`/surfaces`、`/web`、`/react`），参考 `apps/roam` 的架构。
3. **纯浏览器直连受限模式**：`@earendil-works/pi-ai` 与 `@earendil-works/pi-agent-core` 本身可在浏览器运行，但没有本地文件系统与 shell 工具。

## 最小路线

如果只想最快证明"能接"：

### SDK 路线

1. 安装 `@earendil-works/pi-coding-agent`（配套 `@earendil-works/pi-ai`、`@earendil-works/pi-agent-core`）或从 monorepo 构建。
2. `import { createAgentSession } from "@earendil-works/pi-coding-agent"`。
3. 调用 `const { session } = await createAgentSession({ model })`。
4. 调用 `session.subscribe(listener)` 接收流式事件。
5. 调用 `await session.prompt("hello")`，结束时调用 `session.dispose()`。

### RPC 路线

1. 启动 `pi --mode rpc --no-session`（或 `node dist/cli.js --mode rpc`）。
2. 向 stdin 写入 `{"id":"1","type":"prompt","message":"hello"}\n`。
3. 从 stdout 逐行读取 JSONL 响应与顶层事件，直到收到 `{"type":"agent_settled",...}`。
4. 关闭 stdin 等待进程有序退出。

详细调用顺序与 `AgentSessionRuntime` 见 [`03-runtime-api.md`](03-runtime-api.md)。

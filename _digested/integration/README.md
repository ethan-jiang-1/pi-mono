# 集成专题

想把 pi-mono 接进自己的产品（Web、桌面应用、IDE 插件、CI 或后端任务），又不想把终端 TUI 当外壳时，你面临的第一个问题不是“调哪个 API”，而是：**选哪条嵌入轨道？**

`pi-coding-agent` 没有内建 HTTP server，也不是 server-first 架构；仓库把外部嵌入清晰拆成了 **Track 1（单会话 library-first）** 与 **Track 2（持久会话 / 远程执行 / 多进程应用）**。先花 15 秒看清两条轨道的边界，再按你的场景跳转对应章节。

![pi-mono 两条现代嵌入轨道与 library-first 边界](figures/integration-dual-track.svg)

## 先记住四条边界

- **两条轨道彼此解耦**：`@earendil-works/pi-coding-agent`（Track 1）**不依赖** `pi-durable` 或 `chord`（Track 2）；只做单会话嵌入完全不必碰 Chord。
- **没有内建 HTTP server**：Track 1 走 SDK 同进程（`createAgentSession` / `AgentSessionRuntime`）或 RPC 子进程（`pi --mode rpc`，33 个严格 LF-only JSONL 命令）；暴露 Web 接口需宿主自建薄包装层，或直接改用 Track 2 的 `@earendil-works/chord/http` + `apps/roam`。
- **TUI 不是可遥控的 UI API**：终端 TUI 只是基于 `@earendil-works/pi-tui` 的参考客户端，宿主可复用核心 agent runtime，但不能遥控快捷键、picker 与布局。
- **先判持久化与远程需求，再判语言**：崩溃续跑、SSH 远程工作区或多进程插件热重载直接评估 Track 2；本地嵌入优先 JS/TS SDK，跨语言或隔离场景选 RPC 子进程。

---

## 深水区：完整导读、对比与源码锚点

> 目标读者：想把 pi-mono 接进自己的产品，但不想直接使用终端 TUI 的人。

## 这个专题为什么重要

这里研究的不是"怎么打开终端"，而是一个更关键的问题：

**pi-mono 能不能变成别的产品里的 agent 引擎？**

也就是说，宿主系统不一定想要终端界面，但想要它背后的能力：创建 session、发送 prompt、流式接收模型输出和工具事件、处理权限、管理 compaction、恢复长会话、fork session 树，或在多进程与远程工作区里运行持久会话。

这个专题把各种接法都看成 **integration harness**。harness 可以理解成"接线架 / 试验台 / 宿主接入壳"：它把你的产品和 pi-mono 的 agent runtime 接起来，让你能在自己的 UI、后台任务、CI、编辑器或自动化系统里利用这些能力。

## v1.10.0 的两条现代嵌入轨道

当前 monorepo 包含 **12** 个 `packages/*`（其中 **11** 个公开 npm 包，另 1 个私有包 `packages/evals`），面向外部嵌入形成了两条清晰的现代轨道：

| 轨道 | 核心包与入口 | 适合场景 | 关键特征 |
|---|---|---|---|
| **Track 1：单会话 / 轻量嵌入** | `@earendil-works/pi-coding-agent` SDK（`createAgentSession()` / `createAgentSessionRuntime()`）与 RPC 子进程（`pi --mode rpc`，JSONL，33 个命令） | Node/Bun 进程内集成、Electron/Tauri 后端、IDE 插件、CI 脚本、跨语言子进程控制 | 本地 JSONL 会话（`SessionManager`）、`AgentSessionEvent` 事件流、内置工具与 `core/extensions` 扩展系统；`pi-coding-agent` **不依赖** `pi-durable` 或 `chord` |
| **Track 2：持久化 / 远程执行 / 多进程应用** | `@earendil-works/pi-durable`（`Harness.open()`）+ `@earendil-works/pi-env`（`RemoteExecutionEnv`）+ `@earendil-works/chord` v2 | 崩溃可续跑的长任务、SSH/relay 远程工作区、多进程 server/worker/Web/TUI 插件化应用（如 `apps/roam`） | 事务化提交与可挂起任务状态机（SQLite/JSONL/IndexedDB/`StoreStorage`）、Rust `pi-env` 远程守护进程、Chord v2 多进程对象与热重载插件运行时；`chord` 仅依赖 `pi-schema` + `pi-telemetry` |

本目录主体聚焦 **Track 1（SDK 与 RPC）**，并在架构对比、能力边界与 `07-chord-and-facets.md` 中指明何时切换到 **Track 2**（详细展开见 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md)、[`../architecture-next/chord.md`](../architecture-next/chord.md) 与 [`../architecture-next/apps-p2-p3.md`](../architecture-next/apps-p2-p3.md)）。

## pi-mono 和 OpenCode 的集成路径对比

| 维度 | OpenCode | pi-mono |
|---|---|---|
| 集成范式 | **server-first**（HTTP/SSE） | **library-first**（Track 1：SDK in-process / RPC 子进程；Track 2：Durable + pi-env + Chord v2 多进程应用框架） |
| 主要嵌入方式 | `opencode serve` + SDK v2 sidecar | Track 1：`createAgentSession()` / `createAgentSessionRuntime()` 或 `RpcClient` 子进程；Track 2：`Harness.open()` + `RemoteExecutionEnv` + Chord v2 |
| 跨语言方案 | HTTP + SSE | JSONL over stdin/stdout（33 个 RPC 命令） |
| Web / 多进程架构 | 连接本地 server 的前端 | Track 1 需宿主自建 HTTP/WS 包装；Track 2 由 Chord v2（`/http`、`/workers`、`/surfaces`、`/web`）+ Durable 驱动 `apps/roam`（早期纯前端 web-ui 包已移除） |
| 权限模型 | 事件驱动交互式弹窗（`/permission` reply） | hook-based（`beforeToolCall` / 扩展 `tool_call`；Durable 侧还支持 `beforeTool` gate 挂起审批） |
| 事件与状态通道 | SSE stream（`/event`） | Track 1：`session.subscribe()` 或 RPC stdout 顶层 JSONL 事件流；Track 2：Chord `WatchHandle` 观察 `ConversationView` 与文档 |
| session 持久化 | Server 端文件 | Track 1：本地 JSONL（`SessionManager`）；Track 2：Memory / SQLite / JSONL / IndexedDB / `StoreStorage` |
| TUI | Solid.js 终端客户端 | 自研差分终端 UI 库 `@earendil-works/pi-tui`（interactive mode，主屏/全屏双渲染器） |

核心结论：

> Track 1 的 pi-mono 更适合**嵌入已有进程**（Electron/Tauri 后端、本地脚本服务、IDE 插件）或通过 JSONL RPC 做子进程控制；若需要崩溃续跑、远程工作区或多进程 Web/TUI 应用，直接评估 Track 2（Durable + pi-env + Chord v2）。

## 最简单的心理图

```mermaid
flowchart LR
  Host["你的 App<br/>界面和产品逻辑"] -->|Track 1: SDK in-process| AgentSession["AgentSession / Runtime<br/>直接对象调用"]
  Host -->|Track 1: JSONL stdin/stdout| RpcClient["RpcClient<br/>子进程（33 命令）"]
  AgentSession --> Loop["agentLoop<br/>循环内核"]
  RpcClient --> Loop

  Loop --> Event["AgentSessionEvent stream<br/>事件驱动 UI 更新"]
  Event --> Host

  TUI["原终端 TUI<br/>@earendil-works/pi-tui / interactive mode"] -->|同一套 SDK| AgentSession
  CI["RPC CI 脚本"] -->|JSONL| RpcClient

  AppHost["多进程 / 远程应用<br/>如 apps/roam"] -->|Track 2| Durable["@earendil-works/pi-durable<br/>Harness.open"]
  Durable --> Env["@earendil-works/pi-env<br/>RemoteExecutionEnv"]
  Durable --> Chord["@earendil-works/chord v2<br/>对象 / 插件 / Surfaces"]
```

## 先别一口气读完

这组文档分成入门、进阶和实作三层。按你现在的问题选：

| 你现在的状态 | 读哪篇 |
|---|---|
| 我想先知道 pi-mono 能不能接、两条轨道怎么选、和 OpenCode 有什么不同 | [`01-start-here.md`](01-start-here.md) |
| 我想理解分层架构、为什么没有内建 HTTP server、RPC 协议设计 | [`02-advanced.md`](02-advanced.md) |
| 我准备写代码了，要看 SDK / `AgentSessionRuntime` / RPC 调用顺序 | [`03-runtime-api.md`](03-runtime-api.md) |
| 我要做界面，要知道事件分类、delta 拼装与重连恢复 | [`04-event-model.md`](04-event-model.md) |
| 我要按产品形态选方案（Web/Tauri、CI、Supervisor、IDE、Python） | [`05-recipes.md`](05-recipes.md) |
| 我要核对某类能力能不能外部调用、近期 API 变更与 parity 边界 | [`06-coverage-and-parity.md`](06-coverage-and-parity.md) |
| 我看到源码里到处是 `chord` / `facet`，想知道 Chord v2 与 Track 2 怎么跳转 | [`07-chord-and-facets.md`](07-chord-and-facets.md) |

如果你是第一次看，先读 [`01-start-here.md`](01-start-here.md) 就够。读完能回答一句话：

> 可以直接接核心 agent runtime，但不能把终端 TUI 当成可遥控的远端 UI API。

## 一句话总览

如果宿主是 JS/TS（Node/Bun）且走 Track 1，最推荐直接用 SDK：

```ts
import { createAgentSession } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession({ cwd: "/path/to/project" });
try {
  await session.prompt("fix the failing tests");
} finally {
  session.dispose();
}
```

如果宿主不是 JS/TS，或者需要进程隔离，用 RPC 子进程方案：

```bash
pi --mode rpc --no-session
```

然后通过 stdin 写入 JSONL 命令，stdout 读取 JSONL 响应（`type: "response"`）和顶层事件（如 `message_update`、`agent_settled`）。

## 集成 harness 的基本做法

做一个 harness，不是把源码硬嵌进你的项目，而是先选一个稳定边界：

| Harness 类型 | 适合做什么 | 优先读 |
|---|---|---|
| JS SDK in-process（Track 1） | Node/Bun、Electron/Tauri 后端、IDE 插件、测试 harness | `01-start-here.md`、`03-runtime-api.md` |
| RPC subprocess（Track 1） | 跨语言宿主、需要进程隔离、独立生命周期管理 | `01-start-here.md`、`03-runtime-api.md` |
| 事件驱动 UI harness | 渲染模型流、工具卡、权限阻断、重连恢复 | `04-event-model.md` |
| 后台任务 / CI / IDE harness | 本地 supervisor、一次性检查、编辑器集成 | `05-recipes.md` |
| 持久任务 / 远程执行 / 多进程应用（Track 2） | 可重启任务、SSH 远程工作区、多进程插件化产品 | `07-chord-and-facets.md`、`../architecture-next/` |

## 研究时要坚持的边界

- **先按宿主场景思考。** 不是"源码有什么我就写什么"，而是"Web UI、后台任务、CI、编辑器、远程工作区分别需要什么 harness"。
- **先讲能不能，再讲 endpoint。** 新人先要判断路线，不该一开始就被 RPC command type、`AgentSessionEvent` payload 淹没。
- **核心能力和 TUI 产品外壳分开。** SDK/RPC 能接核心 agent loop，但不能直接遥控完整 TUI（快捷键、picker、布局）。
- **内部 harness 和外部 harness 分开。** `agent/04-Harness` 讲扩展、Skill、工具、系统提示词如何进入 Agent；本目录讲宿主系统怎么接 pi-mono。
- **当前事实和历史设计分开。** 已删除的旧栈归入版本史，不与当前有效路径混淆。
- **保持可落地。** 最终要能指导一个宿主系统真的创建 Session、发 prompt、听事件、处理权限、恢复状态。

## 文档分工

- [`01-start-here.md`](01-start-here.md)：入门版，判断路线、两条嵌入轨道、SDK vs RPC、最小闭环。
- [`02-advanced.md`](02-advanced.md)：进阶版，12 包分层与两条轨道、为什么 Track 1 是 library-first、RPC 协议设计、远程执行与已删除旧栈边界、权限 hook 模型。
- [`03-runtime-api.md`](03-runtime-api.md)：写代码时读，`createAgentSession`、`AgentSessionRuntime` 会话替换、`SessionManager` 与扩展新增面、33 个 RPC 命令调用顺序。
- [`04-event-model.md`](04-event-model.md)：做 UI 时读，`AgentSessionEvent` 分类、41 个 `ExtensionAPI.on()` 事件面、delta 拼装、重连恢复与 Durable `WatchHandle` 对照。
- [`05-recipes.md`](05-recipes.md)：按产品形态选方案，Web/Tauri、CLI/CI、本地 Supervisor、IDE 插件、Python RPC 客户端。
- [`06-coverage-and-parity.md`](06-coverage-and-parity.md)：能力边界核对表、API 变更增量、远程工作区（`pi-env` + `apps/roam`）、与 OpenCode 对比及历史删除记录。
- [`07-chord-and-facets.md`](07-chord-and-facets.md)：Chord v2 导航页与 v1 历史归档。澄清 `defineService` 在 Chord v2 中已不存在、区分 `core/extensions` 与 Chord v2 文件夹插件，并直达 `architecture-next/` 的权威文档。

## 当前最重要的边界

| 问题 | 答案 |
|---|---|
| 不用 TUI 能不能让它干活？ | 能，Track 1 用 SDK（`createAgentSession`）或 RPC（`--mode rpc`）；Track 2 用 Durable `Harness.open()` |
| 能不能做自己的前端？ | 能，但界面状态要自己做（或基于 Track 2 的 Chord v2 surfaces 构建） |
| 能不能复用核心 agent 能力？ | 能，包括 session、event、工具、compaction、fork/switch、MCP 与 codemode |
| `pi-coding-agent` 有没有内建 HTTP server？ | 没有。Track 1 是 library-first；需要服务端 HTTP/多进程插件化应用可看 Track 2 的 `@earendil-works/chord/http` + `apps/roam` |
| 有没有远程工作区能力？ | Track 1 的 `AgentSession` 面向本地 `cwd`；Track 2 提供官方 `@earendil-works/pi-env`（`RemoteExecutionEnv` + Rust daemon，经 SSH/relay 远程执行） |
| 能不能把它当云端多租户 API 裸用？ | `pi-coding-agent` 不提供多租户认证与隔离；多用户/设备配对边界属于宿主或 Track 2 应用层（`@earendil-works/chord/app`） |

## 源码锚点

- Track 1 SDK 工厂：[`../../packages/coding-agent/src/core/sdk.ts`](../../packages/coding-agent/src/core/sdk.ts)
- Track 1 会话运行时（fork/switch/new/import）：[`../../packages/coding-agent/src/core/agent-session-runtime.ts`](../../packages/coding-agent/src/core/agent-session-runtime.ts)
- Track 1 AgentSession 编排器：[`../../packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)
- Track 1 RPC 协议类型与客户端：[`../../packages/coding-agent/src/modes/rpc/rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts)、[`../../packages/coding-agent/src/modes/rpc/rpc-client.ts`](../../packages/coding-agent/src/modes/rpc/rpc-client.ts)、[`../../packages/coding-agent/src/modes/rpc/jsonl.ts`](../../packages/coding-agent/src/modes/rpc/jsonl.ts)
- Agent 内核循环与类型：[`../../packages/agent/src/agent-loop.ts`](../../packages/agent/src/agent-loop.ts)、[`../../packages/agent/src/types.ts`](../../packages/agent/src/types.ts)
- Session 管理与 Bash 执行器：[`../../packages/coding-agent/src/core/session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts)、[`../../packages/coding-agent/src/core/bash-executor.ts`](../../packages/coding-agent/src/core/bash-executor.ts)
- 自研终端 UI 库：[`../../packages/tui/README.md`](../../packages/tui/README.md)
- Track 2 入口文档：[`../../packages/durable/README.md`](../../packages/durable/README.md)、[`../../packages/env/README.md`](../../packages/env/README.md)、[`../../packages/chord/README.md`](../../packages/chord/README.md)

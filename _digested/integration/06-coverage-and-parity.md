# 06 Coverage And Parity：哪些能接，哪些不是 TUI API

评估嵌入成本时最容易犯两个相反的错：看到终端 TUI 功能齐全，就以为 SDK/RPC 能直接遥控快捷键和面板；或者只盯着 `pi-coding-agent` 的单会话边界，误以为整个仓库没有远程工作区、持久恢复与多进程能力。

本文是一份**平铺可检索的能力边界核对清单**，同时标明 Track 1 覆盖面、近期破坏性变更增量、TUI 非公开体验，以及与 Track 2 / OpenCode 的能力对照。

## 先记住四条边界判断

- **核心 runtime 可接，TUI 交互外壳不可遥控**：快捷键、picker、dialog、全屏选区复制、`/thinking`、`/share` 均属客户端体验，宿主需自绘或投影。
- **单会话边界 ≠ 全仓边界**：`pi-coding-agent` 仅管本地 `cwd` 与单会话 JSONL v3；远程 SSH/relay 工作区（`pi-env`）、事务化崩溃恢复（`pi-durable`）与多用户/多进程插件（`chord` v2 + `apps/roam`）都在 Track 2 官方栈中。
- **近期集成面有几处硬破坏性变更**：Windows `getShellConfig()` 的 `commandTransport: "env"`、`SessionManager.open(path)` 目录语义、`openrouter-chat-images` 改名、以及 `codemode.reachesTools` 返回 `[]`（改用 `pi.registerPendingNamespace()`）。
- **无内建 HTTP server、无 ACP、无内置权限弹窗 API**：Track 1 走 SDK / RPC（33 个 LF-only JSONL 命令）+ hook-based 审批；服务端 HTTP 与 `beforeTool` 挂起审批见 Track 2。

---

## 深水区：完整覆盖矩阵、变更增量与版本史

## 这张表解决什么问题

外部集成最容易掉进两个误区：

- 看到 pi-mono 有功能完备的 TUI，就以为能遥控所有 TUI 快捷键与面板。
- 把 Track 1（`pi-coding-agent` 单会话 SDK/RPC）的边界当成整个仓库的边界，忽略 Track 2（`pi-durable` + `pi-env` + `chord` v2）已经提供的持久任务、远程执行与多进程能力。

准确口径是：当前 monorepo 共 **12** 个 `packages/*`（**11** 个公开 npm 包 + 1 个私有包 `packages/evals`）。Track 1 通过 SDK（进程内）与 RPC（33 个 JSONL 子进程命令）暴露单会话 runtime；Track 2 提供可重启持久会话、SSH/relay 远程工作区与多进程插件运行时（驱动 `apps/roam`）；而 TUI 的交互外壳始终是独立客户端，不是可遥控的外部 API。

## Track 1 Runtime 能力覆盖

| 能力 | 当前外部接入 | 主要锚点 |
|---|---|---|
| 创建/管理 session | SDK：`createAgentSession()` / `createAgentSessionRuntime()`；RPC：启动即带默认会话，新建用 `new_session` | [`sdk.ts`](../../packages/coding-agent/src/core/sdk.ts)、[`agent-session-runtime.ts`](../../packages/coding-agent/src/core/agent-session-runtime.ts)、[`rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) |
| 发送 prompt | SDK：`session.prompt()`；RPC：`{"type":"prompt"}`（返回 `disposition: "started" \| "queued" \| "handled"`） | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) |
| steer / follow-up | SDK：`session.steer()`、`session.followUp()`；RPC：`steer`、`follow_up`（均走扩展 `input` 管线） | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) |
| abort 与等待 idle | SDK：`session.abort()`、`session.waitForIdle()`；RPC：`abort`、监听顶层 `agent_settled` 事件 | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) |
| 事件流 | SDK：`session.subscribe(listener)`；RPC：stdout 顶层 `JsonAgentSessionEvent` JSONL 流 | [`types.ts`](../../packages/agent/src/types.ts)、[`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`json-event.ts`](../../packages/coding-agent/src/modes/json-event.ts) |
| compaction | SDK：`session.compact()`、`session.setAutoCompactionEnabled()`、`session.abortBranchSummary()`；RPC：`compact`、`set_auto_compaction` | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) |
| session fork / clone / switch / import | SDK：`AgentSessionRuntime.fork()`（`position: "before" \| "at"`）、`switchSession()`、`newSession()`、`importFromJsonl()`、`takeUnreportedDiagnostics()`（`SessionManager` 无 `fork`/`switchSession`）；RPC：`fork`、`clone`、`switch_session` | [`agent-session-runtime.ts`](../../packages/coding-agent/src/core/agent-session-runtime.ts)、[`session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts)、[`rpc-mode.ts`](../../packages/coding-agent/src/modes/rpc/rpc-mode.ts) |
| 状态与历史恢复 | SDK：`session.state`、`session.messages`、`session.getSessionStats()`、`session.getContextUsage()`、`session.getLastAssistantText()`；RPC：`get_state`、`get_messages`、`get_session_stats`、`get_last_assistant_text` | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) |
| session entries 浏览与命名 | SDK：`session.setSessionName()`、`session.getUserMessagesForForking()`、`sessionManager.getEntries()` / `getTree()`；RPC：`set_session_name`、`get_fork_messages`、`get_entries`、`get_tree` | [`session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts)、[`rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) |
| 导出（HTML / JSONL） | SDK：`session.exportToHtml(outputPath?, options?)`、`session.exportToJsonl(outputPath?)`；RPC：`export_html`（无 JSONL 导出命令） | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`session-export.ts`](../../packages/coding-agent/src/core/session-export.ts) |
| 模型与轮换范围 | SDK：`session.setModel(model, { persist })`、`cycleModel()`、`setScopedModels()`；RPC：`set_model`、`cycle_model`、`get_available_models`（RPC 不持久化全局默认） | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`sdk.ts`](../../packages/coding-agent/src/core/sdk.ts) |
| 思考深度控制 | SDK：`session.setThinkingLevel(level, { persist })`、`cycleThinkingLevel()`、`getAvailableThinkingLevels()`；RPC：`set_thinking_level`、`cycle_thinking_level`、`get_available_thinking_levels`（解析顺序：`modelThinkingLevels` 覆盖 → 全局默认） | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`settings-manager.ts`](../../packages/coding-agent/src/core/settings-manager.ts) |
| 队列与重试控制 | SDK：`session.clearQueue()`；RPC：`clear_queue`、`set_steering_mode`、`set_follow_up_mode`、`set_auto_retry`、`abort_retry` | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`rpc-client.ts`](../../packages/coding-agent/src/modes/rpc/rpc-client.ts) |
| bash 直接执行与中断 | SDK：`session.executeBash()`、`session.abortBash()`（被信号终止报 `128+n`）；RPC：`bash`（支持 `excludeFromContext`）、`abort_bash` | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`bash-executor.ts`](../../packages/coding-agent/src/core/bash-executor.ts) |
| PowerShell 工具 | SDK：`createPowerShellTool()`（Windows-only，基于 bash 定义+UTF-8 shim）；注意 `pi-durable` 有同名 `createPowerShellTool()`（[`packages/durable/src/tools/bash.ts`](../../packages/durable/src/tools/bash.ts)），跨平台 argv exec 直启 `pwsh`，两者不同 | [`tools/powershell.ts`](../../packages/coding-agent/src/core/tools/powershell.ts)、[`sdk.ts`](../../packages/coding-agent/src/core/sdk.ts) |
| 工具集管理与自定义工具 | SDK：`tools`（含 `+name`/`-name` 修饰符）、`excludeTools`、`noTools`、`customTools`、`getActiveToolNames()`、`getAllTools()`（含 `outputSchema`）、`getToolDefinition()`、`setActiveToolsByName()` | [`sdk.ts`](../../packages/coding-agent/src/core/sdk.ts)、[`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) |
| RPC 命令自省 | RPC：`get_commands`（返回 extension / prompt / skill slash commands） | [`rpc-types.ts`](../../packages/coding-agent/src/modes/rpc/rpc-types.ts) |
| 扩展与模型运行时 | SDK：`CreateAgentSessionOptions.modelRuntime`、`session.hasExtensionHandlers()`、`session.createReplacedSessionContext()`；扩展 41 个 `on()` 事件、`tool_call` `terminate`、`pi.appendUsage()`、`pi.registerPendingNamespace()` | [`runner.ts`](../../packages/coding-agent/src/core/extensions/runner.ts)、[`extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts) |
| auth 预检与模型目录 | CLI：`pi auth check` / `pi auth print-api-key`；静态模型目录定义在 `packages/ai/catalog/`（支持 Radius 离线发现、Meta Muse、Google AI Ultra、llama.cpp router 模型分级标签等） | [`main.ts`](../../packages/coding-agent/src/main.ts)、[`packages/ai/catalog/`](../../packages/ai/catalog/)、[`radius.ts`](../../packages/ai/src/providers/radius.ts)、[`meta.ts`](../../packages/ai/src/auth/oauth/meta.ts) |
| prompt cache warming | setting：`cacheWarming`（`off \| streaming \| idle`，默认 `idle`，最长保温 30 分钟）；通知细分为 `notices.cacheWarming` 等四项独立开关；扩展经 `cache_warming_decision` 干预；无 SDK/RPC 命令 | [`cache-warmer.ts`](../../packages/coding-agent/src/core/cache-warmer.ts)、[`settings-manager.ts`](../../packages/coding-agent/src/core/settings-manager.ts) |
| per-model compaction 与 fallback 约束 | setting：`compaction.modelOverrides["provider/modelId"]`；model compat：`compat.allowedFallbackModels`、`compat.supportsMessageThreads`、`StreamOptions.disableContinuation` | [`settings-manager.ts`](../../packages/coding-agent/src/core/settings-manager.ts)、[`packages/ai/src/types.ts`](../../packages/ai/src/types.ts)、[`docs/models-configuration.md`](../../packages/coding-agent/docs/models-configuration.md) |
| 决策模型（classify）与图像生成 | codemode `models.classify()` / `models.generateImages()` 及扩展 `ctx.modelRegistry.classify()` / `generateImages()`；通用请求协议含 `pi-messages`、`pi-decision`、`pi-image`；`KnownImageApi` 为 `"openrouter-chat-images" \| "openrouter-images" \| "pi-image"` | [`docs/codemode.md`](../../packages/coding-agent/docs/codemode.md)、[`packages/ai/CHANGELOG.md`](../../packages/ai/CHANGELOG.md) |
| 终端能力覆盖与 CLI 选项 | `terminal.hyperlinks/images/trueColor` + 环境变量 `PI_HYPERLINKS`/`PI_TRUE_COLOR`/`PI_IMAGE_PROTOCOL`；`--agent-dir`；`--` end-of-options | [`terminal-image.ts`](../../packages/tui/src/terminal-image.ts)、[`cli/args.ts`](../../packages/coding-agent/src/cli/args.ts) |
| `/bug` 报告与崩溃日志 | interactive mode：`/bug [description]`；崩溃与 `terminal_lost` 写入 `<agentDir>/crashes.json`；无 RPC/SDK 命令 | [`bug-report.ts`](../../packages/coding-agent/src/core/bug-report.ts)、[`crash-log.ts`](../../packages/coding-agent/src/core/crash-log.ts) |

## v1.8–v1.10 关键 API 与破坏性变更增量

面向外部集成者与扩展宿主，近期版本的关键契约变化集中在以下几项：

| 版本 | 变更项 | 性质 | 对集成方/扩展的影响 | 锚点 |
|---|---|---|---|---|
| v1.8.0 | `getShellConfig()` `commandTransport: "env"` 与 `SHELL_COMMAND_ENV_VAR` | Breaking | Windows 下 Git Bash 等 `bash.exe`（除 WSL launcher）改经环境变量 `PI_BASH_COMMAND` 传命令；自行调用 `getShellConfig()` spawn shell 的扩展必须按 `commandTransport` 传参，再拼接到 `args` 末尾会报错 | [`utils/shell.ts`](../../packages/coding-agent/src/utils/shell.ts) |
| v1.8.0 | `SessionManager.open(path)` 目录语义 + `getCustomSessionDir()` / `usesDefaultSessionDir()` | Breaking | 不传 `sessionDir` 打开文件时，后续 `/new`、`/fork`、`/clone` 写入该会话 `cwd` 的默认目录而非原文件目录；需保持旧目录时显式传 `sessionDir` | [`session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts) |
| v1.8.0 | `pi.appendUsage(record)` | Added | 扩展可写入 `UsageEntry`（`UsageRecord`）记录会话消息未覆盖的外部模型用量（如子 agent），计入 `getSessionStats()` 与 footer 成本，不发送给 LLM | [`extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts)、[`session-manager.ts`](../../packages/coding-agent/src/core/session-manager.ts) |
| v1.8.0 | MCP `2026-07-28` stateless revision + `./config-schema` | Added / Changed | `McpClient` 默认先发 `initialize`，被拒则自动切换 `server/discover` + `subscriptions/listen`；`mcp.json` 支持 `"protocol": "2026-07-28"` 与 `"$schema": "https://pi.dev/schemas/mcp.schema.json"`；Windows 下 `command` 内嵌参数改为整体引用并失败，参数须放入 `args` | [`docs/mcp.md`](../../packages/coding-agent/docs/mcp.md)、[`packages/mcp/CHANGELOG.md`](../../packages/mcp/CHANGELOG.md) |
| v1.8.0 | OpenRouter 图像 API 改名 | Breaking | chat-completions 图像 API 改名 `openrouter-chat-images`；`openrouter-images` 改指 OpenRouter `POST <baseUrl>/images`（自定义 `models.json` 需同步更新） | [`packages/ai/CHANGELOG.md`](../../packages/ai/CHANGELOG.md) |
| v1.8.0 | 并发 `prompt()` 与终端失联收尾 | Fixed | 同 tick 并发到达空闲 session 的第二次 `prompt()` 按 `streamingBehavior` 入队而非报错；终端无 SIGHUP 断开时执行 `session_shutdown` 并记 `terminal_lost` 到 `crashes.json` | [`agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts)、[`crash-log.ts`](../../packages/coding-agent/src/core/crash-log.ts) |
| v1.9.0 | `outputSchema` 上报与 codemode `api()` | Added / Changed | `pi.getAllTools()` 与 `session.getAllTools()` 上报工具的 `outputSchema`；codemode 脚本新增 `api(...)` 查询且 `codemode.inlineBudget` 默认值降为 `0`（原 `3000`） | [`extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts)、[`docs/codemode.md`](../../packages/coding-agent/docs/codemode.md) |
| release tag `v1.10.0` | `pi.registerPendingNamespace()` / `getPendingNamespaces()` 与 `codemode.reachesTools: () => []` | Breaking / Added | `codemode` 工具的 `reachesTools` 返回 `[]`，不再在 `tool_call` 中向延迟注册扩展暴露脚本触达的工具名；扩展改用 `pi.registerPendingNamespace(namespace, ready)` 声明连接中的命名空间，codemode 脚本调用时自动等待就绪（最长 1 分钟） | [`extensions/types.ts`](../../packages/coding-agent/src/core/extensions/types.ts)、[`extensions/codemode/tool.ts`](../../packages/coding-agent/src/extensions/codemode/tool.ts) |

## TUI parity 不覆盖

以下能力属于 TUI 客户端体验，不应假设 SDK/RPC 已有等价接口：

| TUI 能力 | 外部 harness 应怎么处理 |
|---|---|
| 快捷键（Ctrl+P 切模型、Ctrl+T 切换思考等） | 宿主 UI 自己定义 |
| 全屏选区复制（`fullscreenCopyOnSelect`） | 宿主 UI 自行决定选区复制行为，无 SDK/RPC 等价物 |
| dialog / picker / toast / status bar / sidebar | 从事件与 `AgentState` 投影自绘 |
| prompt draft / local stash / theme / layout | 宿主自存自绘 |
| timeline 视觉结构与 Markdown 渲染 | 基于事件流中的原始文本与 content blocks 自行渲染 |
| 权限确认弹窗 | 自己实现阻断交互（hook-based，无内置弹窗 API） |
| extension UI（TUI 内的自定义界面） | 可选实现 `ExtensionUIContext` 或处理 RPC `extension_ui_request`，第一版非必须 |
| 交互式 bash（TUI 实时 stdin） | Track 1 SDK/RPC 的 `bash` 只支持非交互一次性执行；需要交互式 PTY 请看 Track 2 `@earendil-works/pi-env` 的 `openTerminal()` |
| `/thinking` 斜杠命令（TUI-only） | 等价于 SDK `setThinkingLevel` / RPC `set_thinking_level` |
| `/share` 会话分享（`sessionShareDestination`） | TUI 专属上传流程（[`settings-schema.ts`](../../packages/coding-agent/src/core/settings-schema.ts)） |
| 跳到底部指示器（`TuiAltScreen.scrollToEndIndicator`）与 `MouseRegion` | 属于 [`@earendil-works/pi-tui`](../../packages/tui/src/index.ts) 组件原语（[`tui-alt-screen.ts`](../../packages/tui/src/tui-alt-screen.ts)、[`mouse-region.ts`](../../packages/tui/src/components/mouse-region.ts)），无 SDK/RPC 等价物 |

TUI 源码在 [`packages/coding-agent/src/modes/interactive/`](../../packages/coding-agent/src/modes/interactive/)，使用自研差分终端 UI 库 `@earendil-works/pi-tui`。它不是 SDK 的 UI 层，只是 SDK 的一个 consumer。

> **嵌入终端面板注记**：TUI 默认运行在 fullscreen（alternate screen）模式。若宿主把 `pi` 嵌入自有终端面板并希望保留普通终端滚动缓冲，需显式配置 setting `tuiMode: "regular"` 或 CLI 参数 `--tui-mode regular`（此时 `fullscreen*` 专属设置不生效）。

## 部分覆盖或需要按轨道选型的能力

| 能力 | 当前判断 |
|---|---|
| 多项目 / 多 workspace | Track 1 `AgentSession` 绑定单个 `cwd`，多项目需多实例；Track 2 支持在 `apps/roam` 中由每 session 独立 worker 进程管理不同工作区 |
| 远程 workspace | **Track 2 已官方提供**：Track 1 `AgentSession` 仅操作本地文件系统，而 Track 2 的 [`@earendil-works/pi-env`](../../packages/env/README.md)（`RemoteExecutionEnv` + Rust `pi-env` daemon，经 SSH 或 relay 协议支持 Linux/macOS/Android/Windows 文件操作、命令、`listFiles`、持久 PTY 终端、`openProcess` 与 `pi-env http`）搭配 `@earendil-works/pi-durable` 支撑 `apps/roam` 的远程工作区 |
| 多用户服务 | Track 1 无认证、隔离与审计；Track 2 在 `@earendil-works/chord/app` 与 `apps/roam` 提供 owner sign-in、设备配对、principal 隔离与可选 users/invites facet |
| 长会话恢复 | Track 1 依赖本地 JSONL v3（`SessionManager`），RPC 进程崩溃需重连；Track 2（`@earendil-works/pi-durable`）提供事务化 checkpoint、崩溃自动续跑、定时休眠与外部信号唤醒 |
| 扩展与包安装验证 | 仓库验证脚本已拆分为 [`scripts/check-package-install.mjs`](../../scripts/check-package-install.mjs)、[`scripts/package-artifacts.mjs`](../../scripts/package-artifacts.mjs)、[`scripts/local-package-install.mjs`](../../scripts/local-package-install.mjs) 与 [`scripts/coding-agent-smoke.mjs`](../../scripts/coding-agent-smoke.mjs) |
| 文件变更追踪 | `edit` / `write` 内置文件变更队列（`withFileMutationQueue`），但不提供独立全局 diff API，需从 tool result 提取 |

## 判断新能力时的规则

看到一个 pi-mono 能力时，先问四个问题：

1. 它是 runtime 状态，还是 TUI 客户端状态？
2. 它属于 Track 1（SDK/RPC）还是 Track 2（Durable / pi-env / Chord v2）？
3. 它是否需要 human-in-the-loop（hook 阻断或 Durable signal 挂起）？
4. 它是否涉及文件、shell、provider credential 或远程 workspace 边界？

如果答案偏向 runtime 且有公开边界，就纳入对应轨道的 integration harness；否则留给宿主自实现。

## 和 OpenCode 的能力对照

| 能力 | OpenCode | pi-mono |
|---|---|---|
| HTTP server | `opencode serve`（端口 + mDNS） | Track 1 无内建 HTTP server；Track 2 提供 `@earendil-works/chord/http` + `/app` 驱动 `apps/roam` |
| SSE 事件流 | 内置 `/event` | Track 1 用 RPC stdout 顶层 JSONL；Track 2 用 Chord link + `WatchHandle` |
| 交互式权限 API | `/permission/:id/reply` | Track 1 为 hook-based（`tool_call` + `ExtensionUIContext` / RPC `extension_ui_request`）；Track 2 支持 `beforeTool` gate 挂起 + `harness.signal()` |
| 交互式问题 API | `/question/:id/reply` | 无独立 HTTP API（走扩展 UI 对话框或 Durable signal） |
| GitHub Action / Slack bot | 预置集成 | 无预置集成 |
| MCP 客户端能力 | CLI 管理 | **官方一级支持**：独立包 `packages/mcp`（`@earendil-works/pi-mcp`，支持 `StdioTransport`、`PipeTransport`、Streamable HTTP、`./oauth` 两段式登录、`./config-schema` 与 MCP `2026-07-28` stateless revision）+ `coding-agent` 内置 `mcp` 扩展（`~/.pi/agent/mcp.json` + `.pi/mcp.json` override，CLI `pi mcp add/remove/list/login/logout`、`--no-mcp`、TUI `/mcp`；锚点 [`extensions/mcp/config.ts`](../../packages/coding-agent/src/extensions/mcp/config.ts)、[`cli.ts`](../../packages/coding-agent/src/extensions/mcp/cli.ts)、[`index.ts`](../../packages/coding-agent/src/extensions/mcp/index.ts)） |
| ACP 编辑器协议 | 支持 | 无 |
| 跨语言方案 | `@opencode-ai/sdk`（JS/TS） | Track 1 RPC JSONL（33 个命令，任意语言可实现） |
| CI JSON stream | `opencode run --format json` | `pi --mode json` 与 RPC stdout JSONL |
| in-process 嵌入 | SDK v2（spawn 子进程） | Track 1 SDK 真 in-process（同一事件循环） |

## 当前推荐口径

对外介绍 pi-mono integration harness 时，可以这样说：

> pi-mono 提供两条嵌入轨道：Track 1（`@earendil-works/pi-coding-agent`）面向单会话本地嵌入，JS/TS 宿主直接用 SDK（`createAgentSession` / `AgentSessionRuntime`，真同进程调用），跨语言或隔离场景用 RPC 子进程（严格 LF-only JSONL，33 个命令）；Track 2（`@earendil-works/pi-durable` + `@earendil-works/pi-env` + `@earendil-works/chord` v2）面向崩溃可恢复任务、远程 SSH/relay 工作区与多进程插件化应用（如 `apps/roam`）。`pi-coding-agent` 不内建 HTTP server，它的终端 TUI 只是基于自研差分终端 UI 库 `@earendil-works/pi-tui` 的参考客户端，不是必须复刻的 API surface。

## 版本史

<!-- archive -->
- **v0.83.0 前**：移除早期纯前端 `apps/web-ui/` 包。
- **v1.0.0**：`packages/agent` 收缩为最小循环内核，删除 `packages/agent/src/harness/` 与 `packages/session-backends/`；持久会话与存储后端迁入 `packages/durable`；`packages/mcp` 与内置 MCP 扩展正式落地；TUI 默认模式切为 fullscreen。
- **v1.2.0**（提交 `7472cda0d`）：整体删除曾于 v0.84 引入、v0.85 重建为 dev-only CBOR 协议栈的 `packages/protocol`、`packages/client`、`packages/server`，以及 `packages/coding-agent/src/experimental/services/`、`experimental/durable/`、`experimental/mini/`（`src/experimental/` 仅余无消费方的 `source-resolver.ts`）；原 `scripts/coding-agent-consumer.mjs` 拆分为 `check-package-install.mjs`、`package-artifacts.mjs`、`local-package-install.mjs`、`coding-agent-smoke.mjs`。
- **v1.5.0**：新增 `packages/schema`（总包数由 11 增至 12）；`packages/ai/scripts/generate-models.ts` 删除，目录定义迁入 `packages/ai/catalog/`；`@earendil-works/pi-ai` 移除 TypeBox 重导出与依赖；`packages/durable` 重写批量提交与 `WatchHandle` 观察模型并删除 `watchEvents()`。
- **v1.5.1–v1.9.0**：Chord v2 转正为唯一运行时并上线文件夹插件（`chord.plugins`）与 link 协议 v5；`apps/p4` 落地并取代 v1.9.0 删除的 `apps/p3`。
<!-- /archive -->

# 10b. 轴 2：挂事件钩子

41 个 `ExtensionAPI.on()` 事件重载覆盖了从启动信任到缓存保活的全链路，但真正容易踩坑的往往不是“找不到钩子”，而是**选错完成边界或误解返回契约**（比如把 `agent_end` 当成彻底结算，或以为 `before_agent_start` 能 `cancel`）。

- **最常用的三组模式**：`before_agent_start`（改 prompt/消息）、`tool_call`（权限闸门与参数检查，支持 `parentToolCallId` 覆盖嵌套调用）、`session_start` + `agent_settled`（重建状态与最终收尾）。
- **`agent_end` ≠ 运行彻底结束**：自动重试、溢出压缩和排队续跑之后才会触发 `agent_settled`；外部宿主应监听后者。
- **可靠性靠两条底线**：`tool_call` 抛异常默认 fail-close 阻断；会话切换或 `/reload` 会使旧运行时失效，防止过期回调串场。

## 用户问题

Pi 的核心循环（agent loop）由一串明确的生命周期事件驱动：启动信任与资源发现 → 会话加载 → 用户输入 → 构造上下文与调用 provider → 执行工具 → 结算与缓存保活。`ExtensionAPI.on()` 提供了 **41** 个事件重载。哪些事件最常用？它们的真实返回契约和安全边界是什么？

## 41 个事件全景分类

对照 `packages/coding-agent/src/core/extensions/types.ts` 中 `ExtensionAPI.on()` 的全部 **41** 个重载，按职责分为七组：

### 1. 启动与资源发现（3 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `project_trust` | 检测到受保护项目资源且无 CLI 覆盖时（仅全局/CLI 扩展可接管） | `{ trusted: "yes" \| "no" \| "undecided", remember? }` |
| `resources_discover` | `session_start` 后（`reason: "startup" \| "reload"`） | `{ skillPaths?, promptPaths?, themePaths? }` |
| `mcp_servers_change` | 绑定后有扩展调用 `registerMcpServer` / `unregisterMcpServer` | 观察并标记当前扩展为 MCP 连接器 |

### 2. 会话生命周期（10 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `session_start` | 会话启动、重载、新建、恢复或分叉（`reason: "startup" \| "reload" \| "new" \| "resume" \| "fork"`，含 `previousSessionFile?`） | 无（在此重建扩展状态） |
| `session_info_changed` | 会话名称变更或清空 | 无 |
| `session_before_switch` | 切换会话前（`reason: "new" \| "resume"`） | `{ cancel?: boolean }` |
| `session_before_fork` | 分叉会话前（`entryId`、`position: "before" \| "at"`） | `{ cancel?: boolean, skipConversationRestore?: boolean }` |
| `session_before_compact` | 自动或手动压缩前（含 `preparation`、`branchEntries`、`reason`、`willRetry`） | `{ cancel?: boolean, compaction?: CompactionResult }` |
| `session_compact` | 压缩成功后 | 无 |
| `session_compact_failed` | 压缩失败或中止后 | 无 |
| `session_before_tree` | `/tree` 分支导航前（含 `preparation`） | `{ cancel?, summary?, customInstructions?, replaceInstructions?, label? }` |
| `session_tree` | `/tree` 分支导航完成后 | 无 |
| `session_shutdown` | 运行时因退出、重载或会话切换而销毁前（`reason: "quit" \| "reload" \| "new" \| "resume" \| "fork"`） | 无（在此清理外部资源） |

### 3. 输入与用户命令（2 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `input` | 收到用户输入（`source: "interactive" \| "rpc" \| "extension"`），位于模板展开与 agent 处理前 | `{ action: "continue" }` / `{ action: "transform", text, images? }` / `{ action: "handled" }` |
| `user_bash` | 用户通过 `!` 或 `!!` 前缀执行 shell 命令 | `{ operations: BashOperations }` 或 `{ result: BashResult }` |

### 4. Agent 运行与结算边界（9 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `before_agent_start` | 每次运行开始前（`messageType: "user" \| "custom"`，含可变 `systemPromptOptions` 与只读 `systemPrompt`） | `{ message?: CustomMessagePayload, systemPrompt?: string }` |
| `agent_start` | agent loop 开始 | 无 |
| `turn_start` | 单个推理回合开始 | 无 |
| `turn_end` | 单个回合结束（含 `message`、`toolResults` 与边界草案 `entries`/`continue`） | `{ entries?: SessionBoundaryDraft[], continue?: boolean }` |
| `agent_end` | 一轮 agent loop 结束（注意后续仍可能有自动重试、溢出压缩或排队续跑） | 无 |
| `agent_before_settle` | 最终结算前（可追加边界 entry 或强制继续下一轮请求） | `{ entries?: SessionBoundaryDraft[], continue?: boolean }` |
| `agent_settled` | 运行彻底结算（不再有自动重试、压缩或续跑，含 `aborted`）——外部宿主应监听此事件而非只看 `agent_end` | 无 |
| `ui_prompt_start` | Pi 开始等待阻塞式扩展 UI 弹窗（`select`/`confirm`/`input`/`editor`/`custom`） | 无 |
| `ui_prompt_end` | 阻塞式扩展 UI 弹窗结束 | 无 |

### 5. 上下文、Provider 与缓存保活（7 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `context` | 每次 LLM 请求前（仅含非系统消息；Pi 负责保护并恢复 prompt 与工具声明） | `{ messages?: AgentMessage[] }` |
| `context_with_system` | 所有 `context` 处理器之后，含完整 system message；处理器对 prompt 与工具声明全权负责 | `{ messages?: AgentMessage[] }` |
| `before_provider_headers` | HTTP 请求头组装完成、发出前（原地修改 `event.headers`，设 `null` 删除头） | 无（原地修改） |
| `before_provider_request` | provider 请求体发出前 | 返回替换后的 payload |
| `after_provider_response` | 收到 provider HTTP 响应头（流消费前，含 `status`、`headers`） | 无 |
| `provider_stream_event` | provider 流事件解析后、规范化前 | 无（只读观察） |
| `cache_warming_decision` | 每次 prompt cache 保活刷新发出前（含 `warmCost`、`missCost`、`continuationProbability`、`action`） | `{ action?: "warm" \| "stop" }` |

### 6. 消息流与工具管线（8 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `message_start` | 任意消息开始（user / assistant / toolResult） | 无 |
| `message_update` | assistant 流式增量更新（含 `assistantMessageEvent`） | 无 |
| `message_end` | 消息定稿后 | `{ message?: AgentMessage }`（必须保持原 role） |
| `tool_call` | 工具执行前（`event.toolName`、`event.input` 可原地修改；支持 `parentToolCallId` 标识 codemode 等嵌套调用） | `{ block?: boolean, reason?: string, terminate?: boolean }` |
| `tool_execution_start` | 工具真正开始执行（含 `parentToolCallId?`） | 无 |
| `tool_execution_update` | 工具执行流式局部输出（含 `parentToolCallId?`） | 无 |
| `tool_execution_end` | 工具执行结束（含 `isError`、`durationMs?`、`parentToolCallId?`） | 无 |
| `tool_result` | 工具返回结果后、写回对话前（含 `content`、`structuredContent?`、`details`、`isError`、`usage?`） | `{ content?, details?, structuredContent?, isError?, usage? }`（替换 `content` 时若未同时返回 `structuredContent` 会丢弃旧结构化内容） |

### 7. 模型与思考等级切换（2 个）

| 事件 | 触发时机 | 可返回控制 |
|---|---|---|
| `model_select` | 模型切换后（`source: "set" \| "cycle" \| "restore"`） | 无 |
| `thinking_level_select` | 思考等级切换后 | 无 |

## 最常用的三种模式

尽管有 41 个事件，绝大多数实用扩展集中在以下三组模式：

### 模式 1：`before_agent_start` — 注入指令与调整工具集

`before_agent_start` 支持三种修改方式：原地修改 `event.systemPromptOptions`、返回 `{ systemPrompt }` 整体覆盖本轮系统提示，或返回 `{ message }` 追加一条自定义消息；工具集切换调用 `pi.setActiveTools(...)`（位于 `pi` 上，不在 `event` 上）：

```typescript
pi.on("before_agent_start", async (event, _ctx) => {
    pi.setActiveTools(["read", "grep", "find", "ls"]);
    return {
        systemPrompt: `${event.systemPrompt}\n\nYou are in read-only mode. Do NOT modify any files.`,
    };
});
```

如果需要取消某个操作，可取消的是 `session_before_switch`、`session_before_fork`、`session_before_compact`、`session_before_tree`（返回 `{ cancel: true }`），或用 `input` 返回 `{ action: "handled" }` 截断用户输入；`before_agent_start` 本身没有 `cancel` 返回字段。

### 模式 2：`tool_call` — 权限闸门与参数检查

`tool_call` 使用 `event.toolName` 和 `event.input`（配合类型守卫 `isToolCallEventType("bash", event)` 缩窄参数类型），阻断时返回 `{ block: true, reason }`：

```typescript
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";

pi.on("tool_call", async (event, _ctx) => {
    if (isToolCallEventType("bash", event) && event.input.command.includes("rm -rf")) {
        return { block: true, reason: "Destructive rm -rf is blocked" };
    }
    return;
});
```

MCP 工具和 `codemode` 脚本内部发起的嵌套工具调用（携带 `event.parentToolCallId`）同样经过 `tool_call` 与 `tool_result` 管线，因此一份权限扩展即可覆盖内置工具、扩展工具、MCP 工具与嵌套脚本调用。

### 模式 3：`session_start` + `agent_end` / `agent_settled` — 状态重建与统计

在 `session_start` 中扫描 `ctx.sessionManager.getBranch()` 重建分支状态（涵盖启动、重载、新建、恢复、分叉全部场景），在 `agent_end` 或 `agent_settled` 中做统计和收尾：

```typescript
pi.on("agent_settled", async (event, ctx) => {
    if (!event.aborted && ctx.hasUI) {
        ctx.ui.notify("Run settled", "info");
    }
});
```

## 安全与可靠性模型

1. **`tool_call` 异常 fail-close**：权限或校验处理器抛出异常时，工具调用会被阻断而非静默放行。
2. **过期运行时防护**：会话切换或 `/reload` 会使旧扩展运行时失效（`ExtensionRuntimeState.invalidate()`），防止过期回调继续操作已被替换的会话。
3. **默认白名单与最终闸门分层**：`settings.json` 中的 `defaultTools` 控制初始声明面，若要对特定参数或高风险命令做硬拦，应在 `tool_call` 中写最终检查（但请记住，进程内拦截属于防误操作护栏，不能替代 OS/容器沙箱，见 [12_security_boundaries.md](../12_security_boundaries.md)）。

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`ExtensionAPI.on()` 全部 41 个事件重载与返回类型定义
- `packages/coding-agent/docs/extensions.md`：[Lifecycle Overview](../../../packages/coding-agent/docs/extensions.md#lifecycle-overview) 与逐事件说明
- `packages/coding-agent/examples/extensions/permission-gate.ts`：`tool_call` 拦截示例
- `.pi/extensions/tps.ts`、`prompt-url-widget.ts`：仓库内实际扩展

## 最小例证

**例证 1（`tool_call` 统一覆盖）**：启用 `permission-gate.ts` 后，无论模型直接调 `bash` 还是在 `codemode` 脚本里调 `tools.bash(...)`，`tool_call` 都会触发并按同一规则放行或返回 `{ block: true, reason }`。

**例证 2（`agent_end` vs `agent_settled`）**：某轮触发上下文溢出自动压缩并自动续跑时，`agent_end` 会先触发一次，而 `agent_settled` 只在压缩续跑彻底结束后触发一次——自动化通知或外部宿主集成应挂在 `agent_settled`。

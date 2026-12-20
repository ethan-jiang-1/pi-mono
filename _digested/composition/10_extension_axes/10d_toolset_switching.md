# 10d. 轴 4：运行时切换工具集与暴露面

接上几十个 MCP 工具后，全量声明会瞬间塞爆上下文；但如果直接把工具删掉，模型又没法干活。轴 4 解决的核心两难是**把“工具是否注册可执行”和“是否直接声明进每次请求的 schema”拆成两个独立维度**。

- **`pi.setActiveTools()` 只控直接声明面**：`codemode` 与 `deferred` 暴露的工具即便不在活跃声明集里，仍可被 `codemode` 脚本或 `ctx.executeTool()` 调用。
- **五档 `ToolExposure` 各司其职**：`direct`（常驻声明）、`model-only`（仅模型直调，防嵌套递归）、`codemode`（MCP 默认，近零声明开销）、`deferred`（`tool_search` 命中后再加载）、`hidden`（保留注册但屏蔽）。
- **`--tools` 默认豁免 MCP**：要连同 MCP 一起过滤，需含 `mcp__*` 条目、显式 `--exclude-tools 'mcp__*'` 或 `--no-mcp`。

## 用户问题

Pi 内置 8 个工具（默认激活 4 个：`read`、`bash`、`edit`、`write`；另含 `grep`、`find`、`ls`、`powershell`）。除了启动时筛选，怎么在运行时动态切换到只读讨论模式？面对几十个 MCP 工具或异步连接的服务，Pi 又是怎么做到“工具可执行，但不塞爆模型上下文”的？

## 活跃声明集：`pi.setActiveTools()`

`pi.setActiveTools(toolNames)` 在运行时切换**直接声明给模型**的工具列表（注意方法挂在 `pi` 上，不在 `event` 上；未知工具名和 `hidden` 工具会被忽略）：

```typescript
// 切到只读模式：仅向模型声明读与搜索工具
pi.setActiveTools(["read", "grep", "find", "ls"]);

// 恢复默认编码工具集
pi.setActiveTools(["read", "bash", "edit", "write"]);
```

典型用途是“只读讨论模式”（结合 `before_agent_start`）：

```typescript
pi.on("before_agent_start", async (event, _ctx) => {
    pi.setActiveTools(["read", "grep", "find", "ls"]);
    return {
        systemPrompt: `${event.systemPrompt}\n\nYou are a thinking partner. Default: Discussion. Do not modify files.`,
    };
});
```

调用 `pi.getActiveTools()` 可读取当前活跃声明集，`pi.getAllTools()` 返回全部已注册工具及其 `parameters`、`outputSchema`、`exposure`、`namespace`、`annotations`、`reachesTools` 等元数据。

## 五种工具暴露档位（`ToolExposure`）

`ExtensionAPI.registerTool()` 的 `ToolDefinition.exposure`（定义于 `packages/coding-agent/src/core/extensions/types.ts`）把“工具是否注册”、“是否直接声明给模型”和“是否能被其他工具通过 `ctx.executeTool()` 调用”拆解为五档：

| `exposure` | 注册时是否默认激活 | 是否直接声明给模型 | 能否被 `codemode` / `executeTool` 调用 | 典型用途 |
|---|---|---|---|---|
| `direct`（默认） | 是（除非 `defaultActive: false`） | 活跃时是 | 活跃时是 | 常规内置工具、高频扩展或 MCP 工具 |
| `model-only` | 是（除非 `defaultActive: false`） | 活跃时是 | **否** | 编排型或交互型工具（如 `codemode`、`tool_search`、问卷弹窗），防止递归或脚本越权调用 |
| `codemode` | 否 | 否（除非显式激活） | **始终可调** | 默认 MCP 工具与适合脚本组合/过滤的数据工具；`codemode` 区块列出其命名空间或名称 |
| `deferred` | 否 | 否（直到 `tool_search` 命中加载） | **始终可调** | 大型工具集：`codemode` 不默认列出，由 `tool_search` 检索后加入当前分支声明 |
| `hidden` | 否 | 否（`setActiveTools` 忽略） | 否 | 保留注册但当前屏蔽的工具或 MCP 子集 |

关键推论：**`getActiveTools()` / `setActiveTools()` 控制的是直接声明面**；`codemode` 和 `deferred` 暴露的工具无论是否在活跃声明集里，都保持对 `codemode` 脚本与 `ctx.executeTool()` 可达。

## 结构化输出、工具编排与异步命名空间

围绕 `codemode` 与延迟连接的 MCP 服务器，`ToolDefinition` 与 `ExtensionAPI` 还提供了四项关键能力：

1. **`outputSchema` 与 `structuredContent`**：工具可在 `ToolDefinition.outputSchema` 声明结果数据的 JSON Schema，并在执行成功时返回 `structuredContent`。`codemode` 脚本调用这类工具（例如内置 `bash` 返回 `{ output, truncated, full_output_path?, exit_code, wall_time_seconds }`）时直接拿到结构化对象而非纯文本；`tool_result` 钩子若改写 `content` 而未同步返回 `structuredContent`，旧结构化内容会被自动清除以避免脱敏泄露。
2. **`reachesTools(input)`**：由能够调用或加载其他工具的编排工具声明（如 `tool_search` 返回 `"all"`，或返回输入中可能引用到的工具/命名空间词项；自己主动等待 pending namespace 的工具如 `codemode` 返回 `[]`）。晚注册工具的扩展（如连接中的 MCP server）可在 `tool_call` 中据此等待所需工具完成注册再放行。
3. **`pendingNamespaces`（`pi.registerPendingNamespace` / `pi.getPendingNamespaces`）**：当某个命名空间的工具仍在后台发现（例如首次连接或重连中的 MCP server），扩展可注册一个 `{ namespace, ready: Promise<unknown> }`。在首批工具到达前，`codemode` 系统提示将该命名空间标为 `connecting`，脚本仍可直接调用其工具或 `api("<server>")` / `describeNamespace("<server>")` 并自动等待就绪（最多 1 分钟），无需阻塞整个会话启动。
4. **`prepareLoadout(loadout)`**：编排工具在活跃工具集变化时调整对模型的呈现，返回 `descriptions`（如在 `codemode.mode: "on"` 时为返回结构化值的工具追加脚本调用说明）或 `hiddenDeclarations`（如在 `codemode.mode: "only"` 时从请求中隐藏活跃直接工具，但保留会话分支记录以兼容 `/tree` 与恢复）。

## `--tools`、`defaultTools` 与 MCP 过滤语义

| 维度 | `settings.json` 的 `defaultTools` / CLI `--tools` | 扩展 `pi.setActiveTools()` |
|---|---|---|
| 作用域 | 启动时确定初始声明集（`/reload` 仅增量启用 `defaultTools` 中新加入的工具） | 运行时动态切换，可随命令或事件随时变 |
| 增量语法 | 仅由 `+name` / `-name` 组成的列表在继承集合上增删（如 `pi --tools +codemode`）；含普通名则整体替换 | 传入完整目标活跃名称数组 |
| 会话恢复叠加 | 恢复会话时 `+name` / `-name` 叠加在分支重放出的工具集上；普通名列表、`--no-tools`、`--no-builtin-tools` 整体覆盖 | 由扩展在 `session_start` 或命令中自行决定 |

**Pattern 语法与 MCP 豁免**（实现见 `packages/coding-agent/src/core/mcp-servers.ts` 的 `createToolNameMatcher` / `isMcpToolName` 与 `packages/coding-agent/src/core/agent-session.ts`）：

- `--tools` 与 `--exclude-tools` 支持精确名称或 `*` 全锚定通配模式，与 `mcp.json` 中的 `toolExposure` 共用同一匹配器。
- **MCP 豁免**：`--tools` 默认只筛选非 MCP 的声明工具，**不会隐式移除 MCP 工具**——例如 `pi --tools codemode` 仍保留所有已配置 MCP server 在 `codemode` 下的可达性。
- **`mcp__` 前缀切换**：只要 `--tools` 中任意条目以 `mcp__` 开头（如 `pi --tools read,codemode,'mcp__radius__*'`），MCP 工具也按该白名单过滤。
- **整体排除与关闭**：`--exclude-tools 'mcp__*'` 从全部工具中剔除 MCP 工具；`--no-mcp` 则完全不加载内置 `builtin:mcp` 扩展（不连 server、无 `/mcp`、无 MCP 工具）。

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`ToolExposure`、`ToolDefinition`（`outputSchema`、`reachesTools`、`defaultActive`、`prepareLoadout`）、`PendingNamespace`、`setActiveTools`
- `packages/coding-agent/src/core/mcp-servers.ts`：`createToolNameMatcher`、`isMcpToolName`、`McpExposure`
- `packages/coding-agent/src/core/agent-session.ts`：工具声明面、allowlist 的 MCP 豁免与分支工具集重放
- `packages/coding-agent/docs/codemode.md`、`packages/coding-agent/docs/mcp.md`、`packages/coding-agent/docs/settings.md`
- `packages/coding-agent/examples/extensions/plan-mode/index.ts`：在命令与快捷键中结合 `pi.setActiveTools`

## 最小例证

**例证 1（只读模式切换）**：在扩展里注册 `/readonly` 命令调用 `pi.setActiveTools(["read", "grep", "find", "ls"])`；执行后模型声明集不再包含 `write`/`edit`/`bash`，再执行 `/write-mode` 切回即可。

**例证 2（延迟命名空间不阻塞启动）**：启用一个 `codemode` 暴露的远端 MCP server，会话立即进入首轮提示而无需等它握手完成；扩展调用 `pi.registerPendingNamespace(ns, ready)` 后，若脚本立刻调用该 server 的工具或 `await api("<server>")`，调用端自动等待 `ready` 完成并继续执行。

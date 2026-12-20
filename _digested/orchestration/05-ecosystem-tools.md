# 05 · 外部工具生态：MCP 接入

外部工具生态变化快、schema 质量参差不齐，如果直接把 MCP 做成运行时内核概念或无条件全量声明，单个非法属性名就能让整次 LLM 请求失败，慢速 server 还会卡死启动。

- **独立客户端 + 声明与可达分离**：`packages/mcp` 不依赖官方 SDK；未命中 `--tools` 的 MCP 工具仍可经 codemode/搜索可达，未通过 `isMcpInputSchemaDeclarable` 校验的工具自动回退为仅限 codemode 间接调用。
- **双协议与跨平台关停**：默认 `"auto"` 兼容有状态修订与 `2026-07-28` 无状态协议（`subscriptions/listen`）；`StdioTransport` 在 POSIX 清理进程组，在 Windows 用 `taskkill /T /F` 防孤儿进程挂管道。
- **配置单一事实源与按需连接**：`./config-schema` 同时驱动 TS 类型与 `mcp.schema.json`；`pendingNamespaces` 允许会话先启动、脚本真正触及该命名空间时再等待就绪。

pi 的编排阶梯需要外部能力时，入口是 MCP（`packages/mcp` 独立客户端 + coding-agent 内置扩展）。外部 server 的工具被适配成 `AgentTool` 后，与内置工具、扩展工具同走一条工具结算管线，阶梯上每一级（双队列、codemode 脚本、subagent 工具收缩）都天然覆盖它。但声明面与可达面分离：

- **`--tools` 只选声明面**：未命中的 MCP 工具保持注册但**不直接声明给模型**，仅经 codemode 注入与 `tool_search` 间接可达（注册与声明分流见 `packages/coding-agent/src/core/agent-session.ts` 的 `_isAllowedTool` / `_isActivatable`）；除非 `--tools` 条目本身以 `mcp__` 开头，否则不会移除 MCP 工具。要彻底排除须显式 `--exclude-tools 'mcp__*'` 或 `--no-mcp`。
- **可声明性过滤（`isMcpInputSchemaDeclarable`）**：并非所有 MCP 工具 schema 都能直接声明给 LLM provider——带非法属性名的 `direct` 工具会改走 codemode 间接调用（见下文）。

## 为什么是这个形状：设计考量

`packages/mcp/README.md` 定位明确：“A small, standalone Model Context Protocol client. It does not depend on the official MCP SDK or other pi packages.”（仅依赖 `@earendil-works/pi-schema` 与 `cross-spawn`）。不把 MCP 做成运行时内核概念，而是做成**独立客户端包 + 内置扩展**——MCP server 是进程外的工具来源，接入即获得工具，不获得编排语义。这与 DSH 的对照一致：两边的 MCP 都解决“消费外部工具生态”，不解决“谁调度谁”（[`_faq_on_digested/06_pi_vs_dsh/answer.md`](../../_faq_on_digested/06_pi_vs_dsh/answer.md)）。

## 机制

### 协议版本与 `2026-07-28` 无状态修订

`packages/mcp/src/protocol/types.ts` 定义了两套协议模式（`McpProtocolMode = "auto" | "2026-07-28"`）：

- **传统有状态修订**：`LATEST_PROTOCOL_VERSION = "2025-11-25"`，向下兼容 `2025-06-18`、`2025-03-26`、`2024-11-05`。
- **`2026-07-28` 无状态修订**（`STATELESS_PROTOCOL_VERSION = "2026-07-28"`，实现于 `packages/mcp/src/protocol/stateless.ts`）：无 `initialize` 握手、无服务端会话状态，每次请求在 `_meta` 中携带协议版本、客户端信息与能力。
- **协商策略**：默认 `"auto"` 先尝试 `initialize`，避免早于 `mcp 1.9.4` 的旧 Python server 遇到未知请求直接卡死；仅当 server 拒绝 `initialize` 时，再调用 `server/discover` 切到 `2026-07-28`（若 stdio server 在拒绝后退出，会以 `2026-07-28` 重启一次）。在配置中显式设 `"protocol": "2026-07-28"` 则对双栈 server 直接使用无状态修订。
- **无状态流与交互**：通过 `subscriptions/listen` 流持续跟踪工具列表变更（断流自动重连）；响应 server 的 workspace `roots` 请求，对不支持的 `elicitation` / `sampling` 输入请求直接以错误收口；`structuredContent` 类型放宽为 `unknown`（允许任意 JSON 值，含数组与 `null`）。

### 传输层与 Windows 进程树关停

- **四种传输（3 种运行时传输 + 1 种测试传输）**：`StdioTransport`（`packages/mcp/src/transports/stdio.ts`）、`PipeTransport`（`packages/mcp/src/transports/pipe.ts`，挂接由外部如 `pi-env` 启动的远程进程 stdio 管道）、`StreamableHttpTransport`（`packages/mcp/src/transports/streamable-http.ts`，不支持遗留 SSE），以及 `./testing` 导出的 `InMemoryTransport`（`packages/mcp/src/transports/in-memory.ts`）。HTTP 瞬态错误（408/429/5xx）重试两次（资源读写重试一次，工具调用不重试防重复副作用）。
- **优雅关闭与跨平台进程树清理**（`packages/mcp/src/transports/stdio.ts`）：
  - 关闭按规范分三步：关闭 `stdin` 等待 `STDIN_CLOSE_GRACE_MS`（500 ms）自退出 → 发送 `SIGTERM` → 等待 `closeTimeoutMs`（默认 2,000 ms）后 `SIGKILL` 并销毁 `stdout`/`stderr`（防脱离进程组的孤儿持管道挂死）。
  - POSIX 平台使用独立进程组（`detached: true` + `process.kill(-pid, signal)`），覆盖 `npx` / `uvx` 等包装器拉起的整个子树。
  - **Windows 专门路径**：Windows 无 POSIX 进程组与优雅信号，且 `cross-spawn` 会经 `cmd.exe` 启动 `.cmd` shim；`killProcessTree` 改调 `taskkill /pid <pid> /T /F`（`windowsHide: true`）连带子树一并终止；同时在 `process.once("exit")` 的 `killLiveServers` 中同步执行 `spawnSync("taskkill", ["/F", "/T", ...pidArgs])`（2 s 超时），避免宿主退出时 libuv 仅杀顶层 `cmd.exe` 留下孤儿 server。
- **连接取消语义**：coding-agent 侧 `McpServerConnection`（`packages/coding-agent/src/extensions/mcp/runtime.ts`）以 `shutdown` `AbortController` 管理连接生命周期，`close()` 立即 abort 在途连接与重试退避，避免退出会话时挂等超时。

### 工具适配、可声明性检查与 `pendingNamespaces`

- **内容适配**：`toLlmContent(result)`（`packages/mcp/src/protocol/content.ts`）把 `CallToolResult` 转为 pi-ai 内容块——文本与图像透传、内嵌资源解包、音频/二进制/资源链接转短占位；仅当没有任何 content block 且存在 `structuredContent` 时才把 `structuredContent` 序列化为文本。再包装为 `AgentTool` 进入 [01](./01-loop.md) 工具结算管线。
- **可声明性门禁（`isMcpInputSchemaDeclarable`）**：`packages/mcp/src/input-schema.ts` 递归校验工具 `inputSchema` 中每一层 `properties` 的键名是否满足 `/^[a-zA-Z0-9_.-]{1,64}$/`（跳过 `const`/`enum`/`default`/`examples` 数据字段）。Anthropic 等 provider 会因任意单个非法属性名（如 `$vectorSearch`、`StartTime<`）拒掉整次模型请求；因此 coding-agent 的 MCP 扩展与 `tool_search` 扩展均调用 `isMcpInputSchemaDeclarable`：不合规的 `direct` 工具不会直接声明给模型、也不进 `tool_search` 可加载集合，而是回退为仅由 `codemode` 脚本调用，并在启动诊断中报告。
- **`pendingNamespaces` 与非阻塞连接**（`packages/coding-agent/src/extensions/mcp/index.ts`）：
  - 会话启动时后台并行连接所有 enabled server；首轮 prompt 仅对含 `direct` 工具的 server 最多等待 10 秒。
  - `codemode` / `deferred` 暴露的 server 在尚无已注册工具的连接/重连期间，经 `pi.registerPendingNamespace(serverNamespace(...), ready)` 注册为 pending namespace。`codemode` 声明 `reachesTools: () => []` 不在启动前阻塞，由脚本内调用 `tools.mcp__<server>__<tool>` 或 `api("<server>")` 时按需等待（最长 1 分钟）；`tool_search`（`reachesTools: () => "all"`）与 resource 工具则等待所有 server。
- **配置 Schema 单一事实源（`./config-schema`）**：`@earendil-works/pi-mcp/config-schema`（`packages/mcp/src/config-schema.ts`）使用 `@earendil-works/pi-schema` 声明 `McpStdioServerSchema`、`McpHttpServerSchema`、`McpOAuthSchema` 及可组合字段映射，同时作为包内 TypeScript 类型（`Static<...>`）与宿主发布 `mcp.json` JSON Schema（`https://pi.dev/schemas/mcp.schema.json`）的单一事实源；而运行时 `validateMcpServerConfig`（`config.ts`）仍作为信任边界保留未知字段并执行跨字段校验。
- **项目 override、渲染接管与 OAuth**：
  - `.pi/mcp.json` 中不含 `command`/`url`/`type` 的同名条目为局部 override，只改 `enabled`/`exposure`/`toolExposure`，其余字段（含全局凭据）继续继承；
  - MCP 扩展通过 `pi.registerToolRenderer` 接管 `mcp__(.+?)__(.+)` 渲染，恢复会话时未连上的 server 工具调用也能折叠渲染；
  - OAuth 支持 Client ID Metadata Document（`oauth.clientRegistration: "auto" | "dcr" | "cimd"`）、RFC 9728/8414 发现与 `authServerMetadataUrl` 覆写、以及复用 Pi provider 凭据的 `auth: { provider }`（仅允许写在用户级配置且限 HTTPS / loopback）；细节见 [MCP 文档](../../packages/coding-agent/docs/mcp.md) 与 [`harness/02-Boundaries/2.2`](../harness/02-Boundaries/2.2_no_interop_protocol.md)。

## 边界与上限

- MCP 带来的是**工具**，不是代理：server 不能发起 turn、不能注入消息；推进者仍然是模型与用户（统一维度矩阵里的“外部工具”行）。
- 工具质量参差是生态事实：pi 侧没有 harness 级的 MCP 工具审计或预算；`beforeToolCall` / `tool_call` 钩子配合 `pi.getAllTools()` 暴露的 MCP `readOnlyHint`/`destructiveHint`/`idempotentHint`/`openWorldHint` 注解，是宿主做权限门的天然位置。
- 无沙箱立场延伸到 MCP：stdio server 以用户权限运行；信任边界靠项目信任与人工确认，不在协议层（[`harness/02-Boundaries/2.1`](../harness/02-Boundaries/2.1_no_sandbox.md)）。

## 与相邻原语的关系

- codemode 是 MCP 工具的高吞吐消费方与非法 schema 工具的回退通道，并通过 `pendingNamespaces` 按需等待连接（[04](./04-codemode.md)）；
- subagent 的 `--tools` / `--exclude-tools` / `--no-mcp` 控制子代理对 MCP 工具的可见与可达范围（[03](./03-subagent.md)）；
- durable 侧通过 `ToolNamespace.pending` 与 `ToolRegistration` 把 MCP server 接进持久会话与 Code Mode（[07](./07-durable-tasks.md)）。

## 源码入口

| 路径 | 符号 / 一句话 |
|------|--------------|
| `packages/mcp/README.md` | 独立客户端定位、传输清单与 `toLlmContent` 合同 |
| `packages/mcp/src/protocol/types.ts` | `LATEST_PROTOCOL_VERSION`、`STATELESS_PROTOCOL_VERSION`（`"2026-07-28"`）、`McpProtocolMode`、`DiscoverResult`、`SubscriptionFilter` |
| `packages/mcp/src/protocol/stateless.ts` | MCP `2026-07-28` 无状态协议与 `subscriptions/listen` 实现 |
| `packages/mcp/src/input-schema.ts` | `normalizeMcpInputSchema()`、`isMcpInputSchemaDeclarable()`（`PROPERTY_NAME` 递归校验） |
| `packages/mcp/src/config-schema.ts` | `@earendil-works/pi-mcp/config-schema`：pi-schema 单一事实源配置 schema |
| `packages/mcp/src/transports/stdio.ts` | `StdioTransport`、`killProcessTree()`、`killLiveServers()`（POSIX 进程组 + Windows `taskkill /T /F`） |
| `packages/mcp/src/transports/pipe.ts` | `PipeTransport`、`McpPipe`（挂接外部进程/远程 `pi-env` stdio 管道） |
| `packages/coding-agent/src/core/mcp-servers.ts` | `createToolNameMatcher()`、`isMcpToolName()`、`LIST_MCP_RESOURCES_TOOL` 等命名与匹配入口 |
| `packages/coding-agent/src/extensions/mcp/index.ts` | 内置 MCP 扩展：`pi.registerPendingNamespace()`、`isMcpInputSchemaDeclarable` 分流、`reachesTools` 等待协调 |
| `packages/coding-agent/src/extensions/mcp/runtime.ts` | `McpServerConnection`（`shutdown` `AbortController` 取消语义） |
| `packages/coding-agent/docs/mcp.md` | 官方 MCP 配置、协议版本、OAuth、暴露模式与资源工具说明 |

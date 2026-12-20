# 8. `settings.json` 配置全解

`settings.json` 顶部 schema 允许 `additionalProperties: true`，这意味着**拼错键名或沿用旧键不会报错，只会静默失效**；加上部分配置（MCP、models、凭证、快捷键）其实根本不在 `settings.json` 里。排查配置失效前，先用官方发布的 `$schema` 把真实键名和归属边界钉死。

- **首行必加 `$schema`**：`https://pi.dev/schemas/settings.schema.json` 由源码生成，能在编辑器里当场标红 `thinking`/`tools`/`promptTemplates` 等失效键。
- **认清三类合并边界**：标量项目覆盖全局；资源数组支持 `!pattern`/`+path`/`-path`/`+/-builtin:<name>`；五个键（`defaultProjectTrust`/`cacheWarming`/`httpProxy`/`selfUpdateCommand`/`deviceId`）仅全局有效。
- **不把邻居文件的配置写进来**：MCP 去 `mcp.json`，自定义模型去 `models.json`，密钥去 `auth.json`/环境变量，快捷键去 `keybindings.json`。

## 用户问题

`settings.json` 是 Pi coding-agent 启动时读取的中心配置文件，分散在多个官方文档与配置向导里。哪些键是真实存在的、默认值是什么、哪些键只在全局层生效、哪些配置其实不在 `settings.json` 里？

## 两层位置与合并规则

- **全局层（agent directory）**：`~/.pi/agent/settings.json`（可通过 `PI_CODING_AGENT_DIR` 或 SDK 的 `agentDir` 修改目录）
- **项目层**：`<cwd>/.pi/settings.json`（需要 [project trust](../../packages/coding-agent/docs/security.md#understand-project-trust) 才会加载；唯一例外是 `sessionDir`，在判定 trust 之前就会读取以定位会话）

合并规则（见 [Configuration](../../packages/coding-agent/docs/configuration.md) 与 [Settings Reference](../../packages/coding-agent/docs/settings.md)）：

- 标量与普通对象配置：项目层覆盖全局层（如 `compaction.modelOverrides` 在模型查询前先合并两层对象）。
- 资源数组（`packages`、`extensions`、`skills`、`prompts`、`themes`）：两层合并，并支持 `!pattern`、`+path`、`-path` 与 `+/-builtin:<name>` 过滤。
- **仅限全局层（global-only）的键**：`defaultProjectTrust`、`cacheWarming`、`httpProxy`、`selfUpdateCommand`、`deviceId`（写在项目层会被忽略，防止不受信任仓库改变信任策略、触发付费缓存预热、劫持代理或篡改自更新命令）。

## 官方发布的五份 JSON Schema（`$schema`）

Pi 从 TypeScript 源码生成并发布了五份 JSON Schema（draft 2020-12），发布在 `https://pi.dev/schemas/`，仓库产物位于 `packages/coding-agent/schemas/`，由 `packages/coding-agent/scripts/generate-schemas.ts`（`npm run generate:schemas`）生成：

| Schema URL | 对应配置文件 | 源码事实源 |
|---|---|---|
| `https://pi.dev/schemas/settings.schema.json` | `settings.json` | `packages/coding-agent/src/core/settings-schema.ts` + `settings-defaults.ts` |
| `https://pi.dev/schemas/keybindings.schema.json` | `keybindings.json` | `packages/coding-agent/src/core/keybindings-schema.ts` |
| `https://pi.dev/schemas/mcp.schema.json` | `mcp.json` | `packages/coding-agent/src/core/mcp-config-schema.ts` + `packages/mcp/src/config-schema.ts` |
| `https://pi.dev/schemas/models.schema.json` | `models.json` | `packages/coding-agent/src/core/model-config.ts` + `packages/ai/src/providers/model-schema.ts` |
| `https://pi.dev/schemas/theme.schema.json` | `themes/*.json` | `packages/coding-agent/src/modes/interactive/theme/theme-schema.ts` |

在 `settings.json` 顶部添加 `$schema` 即可获得编辑器校验与补全（运行时保留未知字段，因此靠编辑器 schema 尽早发现拼写错误尤为重要）：

```json
{
  "$schema": "https://pi.dev/schemas/settings.schema.json",
  "defaultProvider": "anthropic",
  "defaultModel": "claude-opus-5-5",
  "defaultThinkingLevel": "medium"
}
```

## 真实键名与默认值全表

以下全部顶层键均对照 `packages/coding-agent/src/core/settings-schema.ts` 与 `packages/coding-agent/src/core/settings-defaults.ts` 核对。

### 1. 模型、思考与提示词缓存

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultProvider` | `string` | 自动选择 | 启动默认 AI provider |
| `defaultModel` | `string` | 自动选择 | 启动默认模型 ID |
| `defaultThinkingLevel` | `"off" \| "minimal" \| "low" \| "medium" \| "high" \| "xhigh" \| "max"` | `"medium"` | 启动默认思考等级（注意不是 `thinking`） |
| `modelThinkingLevels` | `Record<"provider/modelId", ModelThinkingLevel>` | 无 | 按精确 `provider/modelId` 覆盖默认思考等级 |
| `thinkingBudgets` | `{ minimal?, low?, medium?, high? }` | 内置预算 | 为各思考等级自定义 token 预算 |
| `enabledModels` | `string[]` | 全部可用模型 | 启动筛选与 `Ctrl+P` 循环的模型模式（同 `--models`） |
| `hideThinkingBlock` | `boolean` | `false` | 在对话记录中隐藏 thinking 块 |
| `cacheWarming` | `"off" \| "streaming" \| "idle"` | **`"idle"`** | 提示词缓存保活档位；`"idle"` 在运行结束后的空闲期（最长 30 分钟）也会在划算时刷新，`"streaming"` 仅在活跃运行中刷新。**仅全局层有效** |
| `notices.cacheMisses` | `boolean` | `false` | 当响应对 prompt cache 大幅重计费时显示提示 |
| `notices.cacheWarming` | `boolean` | `false` | 显示 cache warming 刷新请求的费用 |
| `notices.compactionCosts` | `boolean` | `false` | 显示 compaction 与 branch summary 的费用 |
| `notices.reasoningDrops` | `boolean` | `false` | 当 provider 丢弃请求中的 reasoning/thinking 项时显示提示 |

### 2. 工具与 Codemode

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultTools` | `string[]` | `["read", "bash", "edit", "write"]` | 启动启用工具列表。普通工具名整体替换继承集合；仅由 `+name` / `-name` 组成的列表在继承集合上增量增删；`[]` 禁用全部内置工具但不影响扩展/SDK 工具。8 个内置工具为 `read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`，也可指名默认未激活的内置扩展工具 `codemode`、`tool_search` |
| `codemode.mode` | `"on" \| "only"` | `"on"` | `codemode` 激活时如何呈现其他工具。`"on"` 保留直接工具声明并注释脚本调用方式，`codemode` 区块仅列无直接暴露的工具；`"only"` 隐藏活跃的直接工具声明，统一通过 `codemode` 脚本调用 |
| `codemode.inlineBudget` | `number` (>= 0) | **`0`** | `codemode` 系统提示区块可用于内联工具声明的估算 token 预算（按字符数 / 4）。超出预算的工具仅列名称或命名空间，由脚本通过 `api()` 按需查询 |

示例（在默认 4 工具基础上追加 `codemode` 与 `grep`）：

```json
{
  "defaultTools": ["+codemode", "+grep"],
  "codemode": {
    "mode": "on",
    "inlineBudget": 0
  }
}
```

### 3. 会话、压缩与分支摘要

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `sessionDir` | `string` | agent 会话目录 | 自定义会话存储目录（同 `--session-dir`）；相对路径相对 cwd 解析；`PI_CODING_AGENT_SESSION_DIR` 与 `--session-dir` 优先级更高 |
| `sessionShareDestination` | `"auto" \| "gist" \| "radius"` | `"auto"` | `/share` 目标。`"auto"` 在已认证 Radius 时用 Radius，否则建 GitHub gist；`"radius"` 不回退 |
| `compaction.enabled` | `boolean` | `true` | 是否启用自动压缩 |
| `compaction.reserveTokens` | `integer` (>= 0) | `16384` | 触发自动压缩的剩余上下文 token 阈值（仅控制何时开始压缩） |
| `compaction.keepRecentTokens` | `integer` (>= 0) | `20000` | 压缩时原样保留的最近上下文 token 数 |
| `compaction.modelOverrides` | `Record<"provider/modelId", { reserveTokens?, keepRecentTokens? }>` | 无 | 按精确 `provider/modelId` 独立覆盖上述两个数值；项目层与全局层对象先合并再查表 |
| `branchSummary.reserveTokens` | `number` | `16384` | `/tree` 生成分支摘要时预留的 token 数 |
| `branchSummary.skipPrompt` | `boolean` | `false` | 为 `true` 时跳过 "Summarize branch?" 询问并默认不生成摘要 |

### 4. 交互与信任

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `steeringMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | 运行中排队 steering 消息的投递方式 |
| `followUpMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | 运行结束后排队 follow-up 消息的投递方式 |
| `externalEditor` | `string` | `$VISUAL` → `$EDITOR` → 平台默认 | `Ctrl+G` 打开外部编辑器的命令 |
| `doubleEscapeAction` | `"tree" \| "fork" \| "none"` | `"tree"` | 输入框为空时连按两次 Escape 的动作 |
| `treeFilterMode` | `"default" \| "no-tools" \| "user-only" \| "labeled-only" \| "all"` | `"default"` | 打开 `/tree` 时的初始过滤模式 |
| `defaultProjectTrust` | `"ask" \| "always" \| "never"` | `"ask"` | 无命令行参数、扩展决策或历史记录时的默认信任策略。**仅全局层有效** |

### 5. 终端、TUI 与渲染

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `theme` | `string` | `"system"` | 内置或自定义主题名；`"system"` 从终端前景/背景/ANSI 色推导；支持 `"light/dark"` 自动切换对 |
| `quietStartup` | `boolean \| "header"` | `false` | `true` 隐藏全部启动输出；`"header"` 仅保留版本与快捷键提示头，隐藏模型范围与资源列表 |
| `tuiMode` | `"regular" \| "fullscreen"` | **`"fullscreen"`** | 交互 TUI 模式；可通过 `"regular"` 或 `--tui-mode regular` 退回标准终端滚动 |
| `fullscreenExitOutput` | `"transcript" \| "resume-hint"` | `"transcript"` | 全屏模式退出时打印的内容（regular 模式无效） |
| `fullscreenScrollbar` | `"auto" \| "always" \| "hidden"` | `"auto"` | 全屏模式滚动条行为（regular 模式无效） |
| `fullscreenCopyOnSelect` | `boolean` | `true` | 全屏模式选区自动复制（regular 模式无效） |
| `fullscreenWheelScrollLines` | `"auto" \| number` | `"auto"` | 全屏模式滚轮行数（数值钳制在 1–100；regular 模式无效） |
| `editorPaddingX` | `number` | `0` | 输入框水平内边距（0–3 格） |
| `outputPad` | `0 \| 1` | `1` | 对话输出、工具输出、`!` 命令输出与摘要块的水平内边距 |
| `autocompleteMaxVisible` | `number` | `5` | 自动补全下拉最大可见条数（3–20） |
| `showHardwareCursor` | `boolean` | `false` | 显示终端原生光标（同时保持 IME 定位） |
| `terminal.showImages` | `boolean` | `true` | 终端支持时显示内联图片 |
| `terminal.imageWidthCells` | `number` | `60` | 内联图片首选宽度（终端格数） |
| `terminal.clearOnShrink` | `boolean` | `false` | 渲染内容缩短时清理空行（未设时可用 `PI_CLEAR_ON_SHRINK=1` 开启） |
| `terminal.showTerminalProgress` | `boolean` | `false` | 输出 OSC 9;4 终端标签页进度条 |
| `terminal.hyperlinks` | `boolean \| "auto"` | `"auto"` | 覆盖 OSC 8 超链接探测 |
| `terminal.images` | `"kitty" \| "iterm2" \| "auto" \| false` | `"auto"` | 覆盖内联图片协议探测 |
| `terminal.trueColor` | `boolean \| "auto"` | `"auto"` | 覆盖真彩色探测 |
| `images.autoResize` | `boolean` | `true` | 发送模型前将图片缩放至最大 2000x2000 |
| `images.blockImages` | `boolean` | `false` | 禁止向 LLM provider 发送任何图片 |
| `markdown.codeBlockIndent` | `string` | `"  "` | 渲染代码块的缩进前缀 |
| `markdown.mermaid` | `"off" \| "final" \| "streaming"` | `"streaming"` | Mermaid 图表渲染时机 |

### 6. 网络、重试与 Shell

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `transport` | `"auto" \| "sse" \| "websocket" \| "websocket-cached"` | `"auto"` | 支持多传输协议 provider 的首选传输 |
| `httpProxy` | `string` | 无 | 作为 `HTTP_PROXY` / `HTTPS_PROXY` 应用于 Pi 管理的 HTTP 客户端。**仅全局层有效** |
| `httpIdleTimeoutMs` | `number \| "disabled"` | `300000` | HTTP 响应头/体空闲超时（ms）；`0` 或 `"disabled"` 关闭 |
| `websocketConnectTimeoutMs` | `number \| "disabled"` | `15000` | WebSocket 连接握手超时（ms）；`0` 或 `"disabled"` 关闭 |
| `retry.enabled` | `boolean` | `true` | 开启针对瞬态故障的 agent 级自动重试 |
| `retry.maxRetries` | `number` | `3` | agent 级最大重试次数 |
| `retry.baseDelayMs` | `number` | `2000` | 指数退避基数（2s、4s、8s） |
| `retry.maxAgentDelayMs` | `number` | `60000` | agent 级单次退避上限（来自 `DEFAULT_MAX_AGENT_RETRY_DELAY_MS`） |
| `retry.provider.timeoutMs` | `number` | 同 `httpIdleTimeoutMs` | provider/SDK 单次请求超时 |
| `retry.provider.maxRetries` | `number` | `0` | provider/SDK 内部重试次数（建议保持 `0`，让 Pi 自行处理配额与限流错误） |
| `retry.provider.maxRetryDelayMs` | `number` | `60000` | 服务端指定重试延迟上限；`0` 不限制 |
| `shellPath` | `string` | 平台默认 | 自定义 shell 可执行路径，支持前导 `~` |
| `shellCommandPrefix` | `string` | 无 | 拼接在每条 bash 命令前的前缀（例如加载 shell alias） |
| `npmCommand` | `string[]` | `["npm"]` | 查找和安装 npm 包所用的 argv 形式命令 |
| `selfUpdateCommand` | `string[]` | 无 | `pi update` 更新 Pi 自身所用的 argv 形式命令，支持 `{packageName}`、`{version}`、`{installSpec}` 占位符；`PI_SELF_UPDATE_COMMAND` 优先。**仅全局层有效** |

### 7. 资源、内置扩展与更新/遥测元数据

| 键 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `packages` | `(string \| PackageSourceObject)[]` | `[]` | npm、git 或本地 Pi 包源；对象形式支持 `source`、`autoload`、`extensions`、`skills`、`prompts`、`themes` 精确裁剪 |
| `extensions` | `string[]` | `[]` | 额外扩展路径与内置扩展开关。四个内置扩展名为 `builtin:mcp`、`builtin:llama.cpp`、`builtin:codemode`、`builtin:tool-search`（默认加载；可用 `-builtin:mcp` 关闭，项目层 `+builtin:<name>` / `-builtin:<name>` 覆盖全局层） |
| `skills` | `string[]` | `[]` | 额外 skill 文件或目录路径（如 `["~/.claude/skills"]`） |
| `prompts` | `string[]` | `[]` | 额外 prompt 模板文件或目录路径（注意键名是 `prompts`，不是 `promptTemplates`） |
| `themes` | `string[]` | `[]` | 额外主题文件或目录路径 |
| `enableSkillCommands` | `boolean` | `true` | 是否在交互命令补全中注册 `/skill:name` |
| `collapseChangelog` | `boolean` | `false` | 更新后折叠 Pi 自身及扩展包的更新日志（每个扩展包一行） |
| `warnings.anthropicExtraUsage` | `boolean` | `true` | 当 Anthropic 订阅认证可能触发付费 extra usage 时显示警告 |
| `enableAnalytics` | `boolean` | `false` | 显式选择加入分析数据共享（不是 `telemetry`） |
| `trackingId` / `deviceId` / `lastChangelogVersion` / `radiusIntroShown` / `extensionChangelogVersions` | `string` / `boolean` / `Record` | 自动维护 | Pi 自身维护的状态与版本记录字段（其中 `deviceId` 仅全局层） |

旧版已弃用并自动迁移的键（不要在新配置中使用）：`queueMode`（迁至 `steeringMode`）、`websockets`（迁至 `transport`）、`showCacheMissNotices`（迁至 `notices`）、`retry.maxDelayMs`（迁至 `retry.provider.maxRetryDelayMs`）、对象形式的 `skills`（迁至 `string[]` + 顶层 `enableSkillCommands`）。

## 明确不在 `settings.json` 里的配置

以下几类配置常被误写进 `settings.json`，但它们各自归属独立文件或运行时契约：

| 需求 | 实际位置 / 机制 | 说明 |
|---|---|---|
| **MCP 服务器配置** | `~/.pi/agent/mcp.json` 与 `.pi/mcp.json` | 见 [MCP Servers](../../packages/coding-agent/docs/mcp.md)。使用 `mcpServers`、`exposure`（默认 `"codemode"`）、`toolExposure`、`protocol`（`"auto"` / `"2026-07-28"`）、`oauth.clientRegistration`（`"auto"` / `"dcr"` / `"cimd"`）、`autoEnableCodemode`；对应 schema 为 `https://pi.dev/schemas/mcp.schema.json` |
| **自定义模型与兼容端点** | `~/.pi/agent/models.json` | 权威参考见 [models-configuration.md](../../packages/coding-agent/docs/models-configuration.md)；内置模型目录定义源位于 `packages/ai/catalog/`（不要直接手改 `packages/ai/src/models.generated.ts`） |
| **API 密钥与 OAuth 凭证** | `~/.pi/agent/auth.json`、`~/.pi/agent/mcp-auth.json` 或环境变量 | `settings.json` 不读取 `apiKey` |
| **快捷键覆盖** | `~/.pi/agent/keybindings.json` | 见 [keybindings.md](../../packages/coding-agent/docs/keybindings.md) |
| **Shell 命令传输方式（`commandTransport`）** | 运行时探测 `ShellConfig.commandTransport` | 在 `packages/coding-agent/src/utils/shell.ts`（以及 `packages/durable/src/env/node.ts`）中按平台自动判定 `"argv" \| "stdin" \| "env"`（如 Windows Git Bash 走环境变量 `PI_BASH_COMMAND`），并非 `settings.json` 配置项 |
| **Durable 流式落盘节流** | `packages/durable` 的 `settings.progress.persistWithinMs`（默认 `1000`） | 属于独立持久运行时 `packages/durable/src/harness/agent.ts`，不是 coding-agent 的 `settings.json` 键 |

## 常见误配置与不存在的旧键

1. **误用不存在的键名**：`settings.json` 顶层 schema 允许 `additionalProperties: true`（便于兼容未来字段），因此拼错键名不会报错，只会静默失效。历史上常见的错误键名包括：`thinking`（应为 `defaultThinkingLevel`）、`tools`（应为 `defaultTools`）、`promptTemplates`（应为 `prompts`）、`telemetry`（应为 `enableAnalytics`），以及根本不存在的 `mode`、`maxTurns`、`compactAtTokens`。加上 `$schema` 可让编辑器立刻标红这些错误。
2. **`skills` 写成字符串而非数组**：应为 `"skills": ["~/.claude/skills"]`，而非 `"skills": "~/.claude/skills"`。
3. **只配 `defaultModel` 不配 `defaultProvider`**：两者应成对设置，确保模型解析确定。
4. **在项目 `.pi/settings.json` 里写全局专用键**：`cacheWarming`、`defaultProjectTrust`、`httpProxy`、`selfUpdateCommand` 只从全局层读取。

## 最小推荐配置

```json
{
  "$schema": "https://pi.dev/schemas/settings.schema.json",
  "defaultProvider": "anthropic",
  "defaultModel": "claude-opus-5-5",
  "defaultThinkingLevel": "medium",
  "defaultTools": ["+grep", "+find", "+ls"],
  "skills": ["~/.claude/skills"],
  "cacheWarming": "idle"
}
```

## 锚点

- `packages/coding-agent/src/core/settings-schema.ts`：全部顶层键与嵌套结构的 TypeBox Schema 单一事实源
- `packages/coding-agent/src/core/settings-defaults.ts`：运行时与发布 schema 共享的 `SETTINGS_DEFAULTS`
- `packages/coding-agent/src/core/settings-manager.ts`：全局/项目层合并、`defaultTools` 增量解析、global-only 访问器
- `packages/coding-agent/scripts/generate-schemas.ts` 与 `packages/coding-agent/schemas/`：五份官方 JSON Schema 生成器与产物
- `packages/coding-agent/docs/settings.md`、`packages/coding-agent/docs/configuration.md`、`packages/coding-agent/docs/mcp.md`：官方配置参考

## 最小例证

**例证 1（`$schema` 捕获失效键）**：在 `settings.json` 首行加上 `"$schema": "https://pi.dev/schemas/settings.schema.json"` 后，旧配置里的 `"thinking": "high"` 会立刻失去补全/触发 schema 告警，改成 `"defaultThinkingLevel": "high"` 后通过校验。

**例证 2（`defaultTools` 增量 vs 替换）**：`"defaultTools": ["+codemode"]` 在默认 4 工具（`read`/`bash`/`edit`/`write`）基础上追加 `codemode`；`"defaultTools": ["read", "grep", "find", "ls"]` 则整体替换为只读集合；命令行 `--tools +codemode` 同样支持增量叠加，且不会隐式剔除未命中的 MCP 工具。

# 2. 配置加载链：全局层、项目层、CLI 层的叠加规则

往 `.pi/` 里塞了 `mcp.json` 或扩展，重启 Pi 却什么也没加载；或者改了项目 `.pi/settings.json` 里的 `cacheWarming`，行为毫无变化。这类“配置像没读到”的排查，根源不在配置文件格式，而在 Pi 把发现路径拆成了**全局免 trust、项目 `.pi/` 需 trust、上下文文件链免 trust、CLI 一次性覆盖**四条规则，且不同资源各自采用合并、替换或仅全局语义。

![Pi 配置加载链：全局层、项目层、上下文链与 CLI 覆盖](figures/config-loading-chain.svg)

### 先记住四个核心判断

- **项目 `.pi/` 默认受 project trust 拦截**：除 `sessionDir` 会在判定前读取外，受保护资源与项目 `packages` 都必须经过 CLI 参数、`project_trust` 钩子、`trust.json` 或 `defaultProjectTrust` 放行；非交互模式下 `"ask"` 和 `"never"` 均直接跳过。
- **上下文文件链不受 trust 保护**：`AGENTS.override.md` → `AGENTS.md` → `AGENTS.MD` → `CLAUDE.md` → `CLAUDE.MD` 从 `agent-dir` 和祖先目录沿 cwd 收集，同目录取首个命中，因此任何仓库里的文本指令都应视为不可信输入。
- **五个键仅全局层有效**：`defaultProjectTrust`、`cacheWarming`、`httpProxy`、`selfUpdateCommand`、`deviceId` 写在项目 `.pi/settings.json` 会被忽略。
- **`--tools` 不再隐式移除 MCP**：未命中的 MCP 工具仍可通过 `codemode` / `tool_search` 调用；要彻底关掉 MCP，需显式传 `mcp__*`、`--exclude-tools 'mcp__*'` 或 `--no-mcp`。

## 深水区：三层目录、叠加全景与最小例证

## 用户问题

在 `.pi/` 放了一个 prompt template 或 `mcp.json`，启动 pi 后它没出现；或在 `~/.pi/agent/` 放了一个 skill，也没出现。为什么？

回答这个问题需要理解 pi 的配置加载链——不同文件由不同发现路径加载，三层按“宽 → 窄”叠加，且项目层受 **project trust** 闸门控制。

## 三层总览

| 层 | 位置 | 放什么 | 什么时候生效 | 是否受 trust 控制 |
|---|---|---|---|---|
| **全局层（agent directory）** | `~/.pi/agent/`（可由 `PI_CODING_AGENT_DIR` 覆盖） | 个人 `AGENTS.md`、`settings.json`、`mcp.json`、`keybindings.json`、`models.json`、`auth.json`、`SYSTEM.md`、`APPEND_SYSTEM.md`、全局 `prompts/`、`skills/`、`extensions/`、`themes/` | 所有项目自动 | 否（全信任） |
| **项目层** | `<cwd>/.pi/`（以及上下文文件沿 cwd 向上的目录链） | 项目 `settings.json`、`mcp.json`、`SYSTEM.md`、`APPEND_SYSTEM.md`、项目 `prompts/`、`skills/`、`extensions/`、`themes/`、项目 `.agents/skills/` | 交互确认信任或 `/trust` 保存后加载（仅 `sessionDir` 在 trust 之前读取） | **是**（上下文文件 `AGENTS.md`/`CLAUDE.md` 除外） |
| **CLI 层** | 启动参数 | `-e`、`--skill`、`--prompt-template`、`--theme`、`--tools`、`--exclude-tools`、`--no-tools`、`--no-extensions`、`--no-mcp`、`--models`、`--approve` / `--no-approve` | 仅本次启动 | 否（一次性覆盖） |

## 全局层：`~/.pi/agent/`

完整目录与职责（见 [Configuration](../../packages/coding-agent/docs/configuration.md)）：

```text
~/.pi/agent/
├── AGENTS.override.md / AGENTS.md / CLAUDE.md  → 个人全局上下文（注入 <project_context>）
├── SYSTEM.md / APPEND_SYSTEM.md                → 替换或追加默认 system prompt
├── settings.json                               → 全局偏好、默认值、资源路径与 packages 声明
├── keybindings.json                            → 自定义 TUI 与应用快捷键
├── mcp.json                                    → 全局 MCP 服务器配置
├── models.json                                 → 兼容端点、自定义模型与 modelOverrides
├── auth.json / mcp-auth.json                   → 保存的 provider 与 MCP OAuth 凭证
├── trust.json                                  → 已保存的项目信任决定
├── prompts/*.md                                → 全局 prompt 模板（/命令）
├── skills/                                     → 全局 skills（另兼容 ~/.agents/skills/）
├── extensions/*.ts                             → jiti 加载的全局扩展
└── themes/*.json                               → 全局自定义主题（支持热重载）
```

**关键事实**（来自 `harness/04-Self-Description/4.4_context_layers.md` 与本机审计 `_faq_on_digested/07_pi_usage_scenarios/04_local_audit.md`）：

全局层在所有项目生效，**不受 trust 机制控制**。这既是便利（语言偏好、git 纪律、常用 `keybindings.json` 和个人 `mcp.json` 写一次全项目复用）也是成本放大器（全局层堆 20+ 个 skill 或重扩展，hello-world 项目也要付对应 token 价）。

此外，Pi 通过 `settings.json` 的 `packages` 字段管理 npm、git 或本地 Pi 包（`pi install` 默认写全局 `settings.json`，`-l`/`--local` 写项目 `.pi/settings.json`）；托管包安装目录与临时 `-e` 包缓存位于 agent 目录或项目 `.pi/` 下，并按包内 `extensions/`、`skills/`、`prompts/`、`themes/` 或 `package.json` 的 `pi` 清单发现资源。

## 项目层：`.pi/` 与上下文文件链

项目层分成两类加载行为不同的资产：

### 1. 受 project trust 保护的 `.pi/` 目录

```text
<project>/.pi/
├── settings.json           → 项目级设置、资源路径与项目 packages 声明（覆盖全局层）
├── mcp.json                → 项目 MCP 服务器（同名覆盖或仅覆写 enabled/exposure/toolExposure）
├── SYSTEM.md               → 替换本项目的默认 system prompt（覆盖全局 SYSTEM.md，不合并）
├── APPEND_SYSTEM.md        → 追加本项目指令到 system prompt（覆盖全局 APPEND_SYSTEM.md，不合并）
├── prompts/*.md            → 本项目 prompt 模板（/命令）
├── skills/                 → 本项目 skills（另扫描 cwd 到仓库根的 .agents/skills/）
├── extensions/*.ts         → 本项目扩展（可执行代码）
└── themes/*.json           → 本项目主题
```

**Project trust 闸门**（见 [security.md](../../packages/coding-agent/docs/security.md#understand-project-trust)）：

当 cwd 下存在 `.pi/settings.json`、`.pi/mcp.json`、`.pi/` 下的 `extensions`、`skills`、`prompts`、`themes`、`SYSTEM.md`、`APPEND_SYSTEM.md` 或项目 `.agents/skills` 时，Pi 需要信任决策（空 `.pi/` 不触发）：

1. CLI 参数 `--approve` / `--no-approve` 优先。
2. 全局或 CLI 扩展的 `project_trust` 事件处理器（第一个返回 `"yes"` 或 `"no"` 的生效）。
3. `~/.pi/agent/trust.json` 中针对 cwd 或最近祖先目录的已保存决定（`/trust` 管理）。
4. 全局 `defaultProjectTrust` 设置（默认 `"ask"`；在 print/JSON/RPC 等非交互模式下 `"ask"` 和 `"never"` 均跳过受保护资源）。

唯一在 trust 判定之前读取的项目字段是 `.pi/settings.json` 中的 `sessionDir`（用于先定位会话目录）；其余受保护配置与项目 `packages` 都在授权后才加载或安装。

### 2. 不受 trust 闸门控制的上下文文件链

`AGENTS.override.md`、`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md`、`CLAUDE.MD` 位于目录本身（不是 `.pi/` 内部）。`loadProjectContextFiles` 从 `<agent-dir>` 起，并沿 cwd 向上遍历祖先目录收集上下文文件：

- 同一目录内按 `AGENTS.override.md` → `AGENTS.md` → `AGENTS.MD` → `CLAUDE.md` → `CLAUDE.MD` 取第一个命中文件；`AGENTS.override.md` 只覆盖同目录的 `AGENTS.md`/`CLAUDE.md`，不屏蔽全局层或其他目录。
- 祖先目录越靠近根越先注入，并自动处理 `git worktree` 嵌套时主仓库上下文文件被影子重复加载的问题。
- 上下文文件发现不依赖 project trust，因此任何仓库里的文本指令都应视为不可信输入。

## CLI 层：一次性覆盖

```bash
pi --tools read,grep,find,ls         # 覆盖内置声明工具集
pi --tools +codemode                 # 在默认/settings 工具集上增量追加
pi --exclude-tools 'mcp__*'          # 用通配符排除工具（含 MCP）
pi -e ./my-extension.ts              # 临时加载一个扩展（或 npm:/git: 包）
pi --skill ./custom-skill.md         # 临时加载一个 skill
pi --prompt-template ./tmpl.md       # 临时加载一个 prompt template
pi --use-theme light/dark            # 本次运行指定主题
pi --models claude-opus-5-5          # 显式指定模型范围
pi --no-tools                        # 禁用全部工具
pi --no-extensions                   # 禁用所有扩展（含四个 builtin:* 内置扩展）
pi --no-mcp                          # 仅禁用本次运行的内置 MCP 扩展
```

**CLI 层覆盖全局层 + 项目层**，只对本次运行有效。注意 `--tools` 与 `--exclude-tools` 支持 `*` 通配模式，且 `--tools` **不再隐式移除 MCP 工具**——未命中的 MCP 工具保持注册并可通过 `codemode` / `tool_search` 间接调用，除非条目以 `mcp__` 开头（如 `'mcp__radius__*'`）或显式 `--exclude-tools 'mcp__*'`。详见 [10d_toolset_switching.md](./10_extension_axes/10d_toolset_switching.md)。

## 三层叠加全景

```text
                      CLI 层（本次覆盖）
                           │
         -e / --skill / --prompt-template / --theme
         --tools / --exclude-tools / --no-mcp / --models
                           │
    ┌──────────────────────┼──────────────────────┐
    │  全局层 ~/.pi/agent/ │  项目层 <cwd>/.pi/   │
    │ （所有项目，免 trust）│ （需 project trust） │
    │                      │                      │
    │ settings.json        │ settings.json        │  ← 项目覆盖全局；资源数组合并
    │ mcp.json             │ mcp.json             │  ← 同名替换或仅覆写 enabled/exposure
    │ keybindings.json     │                      │  ← 仅全局层
    │ models.json          │                      │  ← 仅全局层
    │ auth.json            │                      │  ← 仅全局层
    │ SYSTEM.md            │ SYSTEM.md            │  ← 项目替换全局（不合并）
    │ APPEND_SYSTEM.md     │ APPEND_SYSTEM.md     │  ← 项目替换全局（不合并）
    │ prompts/             │ prompts/             │  ← 合并；/reload 热更新
    │ skills/              │ skills/              │  ← 合并（+ ~/.agents/skills、.agents/skills）
    │ extensions/          │ extensions/          │  ← 合并（+ settings.packages 资源）
    │ themes/              │ themes/              │  ← 合并
    │ packages (settings)  │ packages (settings)  │  ← 按包名/URL/路径去重，支持筛选覆盖
    └──────────┬───────────┴──────────┬───────────┘
               │                      │
               │   + 上下文文件链（免 trust）：
               │     <agent-dir>/AGENTS.md + 祖先与 cwd 的 AGENTS(.override).md / CLAUDE.md
               ▼                      ▼
       合并设置 / 加载包 / 连接 MCP / 拼装 system prompt / 注册命令、钩子与工具
```

**重复注册与冲突规则**（见 `harness/01-Architecture/1.2_single_injection.md` 与 `docs/packages.md`）：

- **设置键**：项目 `.pi/settings.json` 覆盖全局层；仅全局键（`defaultProjectTrust`、`cacheWarming`、`httpProxy`、`selfUpdateCommand`、`deviceId`）不被项目层覆盖。
- **`packages`**：同一包（按 npm 包名、去 ref 的 git URL 或规范绝对路径识别）在两层同时声明时，项目项通常替换全局项；若项目项设置 `autoload: false`，则作为全局项的过滤增量叠加。
- **内置可替换扩展**：四个 `builtin:*` 扩展（`builtin:mcp`、`builtin:llama.cpp`、`builtin:codemode`、`builtin:tool-search`）默认加载；当用户扩展注册了同名工具、命令或 flag（如 `pi-mcp-adapter` 注册 `/mcp`）时，带 `replaceable: true` 的内置扩展会自动让位。
- **同名事件钩子**：全部触发，按扩展加载顺序执行。
- **同名 provider / MCP server**：后注册或更高优先级配置生效；`mcp.json` 中的服务器覆盖扩展用 `pi.registerMcpServer()` 注册的同名服务器。

## 对配置决策的影响

1. **所有项目都要用** → 放 `~/.pi/agent/`（全局层）。
2. **只对当前仓库生效（可随团队共享）** → 放 `.pi/`（项目层，信任后生效；不要在 `.pi/mcp.json` 或 `.pi/settings.json` 里放个人凭证）。
3. **临时验证或一次性收窄权限** → 用 CLI 参数（`-e`、`--tools`、`--no-mcp`）。

**常见误配置**：

- 把项目构建命令写进全局 `AGENTS.md` → 切到别的项目时污染上下文。
- 把所有 MCP server 设为 `direct` 暴露 → 工具声明在启动时全部塞进 prompt；保持默认 `codemode` 或按需 `deferred` 才能控制上下文预算。
- 装了项目包或放了 `.pi/extensions/` 却没加载 → 检查 `/trust` 状态，或检查是否用了 `--no-extensions`。
- 修改了配置文件但当前会话没生效 → 运行 `/reload`（`settings.json` 的 `defaultTools` 新增项、keybindings、prompts、skills、themes 与 extensions 均由 `/reload` 重载）。

## 锚点

- `packages/coding-agent/src/core/resource-loader.ts`：`loadContextFileFromDir`、`loadProjectContextFiles`、`omitReplacedExtensions` 与全资源发现
- `packages/coding-agent/src/core/settings-manager.ts`：全局/项目 `settings.json` 合并与 global-only 边界
- `packages/coding-agent/docs/configuration.md`：agent directory 与项目 `.pi` 目录权威对照表
- `packages/coding-agent/docs/security.md`：project trust 受保护资源清单与决策链
- `harness/04-Self-Description/4.4_context_layers.md`：上下文分层机制分析

## 最小例证

**例证 1（trust 闸门）**：在一个未信任仓库的 `.pi/extensions/` 放一个扩展或 `.pi/mcp.json` 配一个服务器，启动 pi 时会先询问是否信任（非交互模式下在默认 `defaultProjectTrust: "ask"` 下直接跳过）。授权后记录到 `~/.pi/agent/trust.json`，后续自动加载。

**例证 2（两层 `settings.json` 叠加）**：全局 `~/.pi/agent/settings.json` 配置 `"defaultTools": ["+grep"]`，项目 `.pi/settings.json` 配置 `"defaultTools": ["+codemode"]`，信任后项目会话同时拿到 `read`/`bash`/`edit`/`write`/`grep`/`codemode`；若项目层改为无前缀列表 `["read", "grep"]`，则整体替换全局选择。

**例证 3（CLI 一次性覆盖与 MCP 豁免）**：全局设置启用了全部 8 个内置工具，临时启动 `pi --tools read,grep,find` 时模型仅声明这 3 个内置工具；同时已连接的 `codemode` 暴露 MCP server 仍保持注册，不会被 `--tools` 隐式移除，除非显式传 `--no-mcp` 或 `--exclude-tools 'mcp__*'`。

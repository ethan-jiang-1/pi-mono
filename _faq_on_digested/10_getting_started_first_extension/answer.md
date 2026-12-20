# 10 — Pi 插件开发指南：按性质选型、正交轴拼装与工程落地

在重型 Agent harness 里，“写一个插件”常被拆成一套自顶向下的层级梯子（Skill → Agent → Sub-agent → MCP），哪怕只是拦截一条危险命令也要走完整脚手架。Pi 反其道而行之：**核心只保留最小 loop 和 8 个原子内置工具（默认激活 4 个）**，你想做的功能属于哪种诉求性质，就向既定接缝挂载哪几条正交轴，其余一切不碰。

![Pi 扩展六类诉求性质与正交轴选型决策树](figures/extension-paradigms-decision.svg)

**先记住 4 个核心判断**：

- **能零代码就别写 TS**：静态 SOP 与审查清单写 `SKILL.md`，不要用钩子改写 `systemPrompt`；但注意 `allowed-tools` 会被 Pi 解析并忽略，硬性权限控制必须用扩展实现。
- **硬拦截必须在宿主层 fail-closed**：安全守卫挂在 `tool_call` / `input` 返回 `{ block: true }`，绝不能指望模型自觉调用“安全检查工具”。
- **跨分支工作流必须扫 `getBranch()`**：仅在 `session_start` 扫描 `getEntries()` 会导致 `/tree` 跳转后出现跨分支幽灵状态；必须同时监听 `session_start` 与 `session_tree`。
- **绝不整段覆写 `systemPrompt`**：动态规则通过 `event.systemPromptOptions.sections` 增量注入，避免击穿 KV Prompt Cache。

> 结论以当前源码为准（全局研究基线与版本台账见 [`../README.md`](../README.md)）。

---

## 深水区：选型矩阵、三问裁决与扩展面参考

### 一、核心结论：扩展是"正交动作的组合"，不是"单一继承树"

在 DeerFlow 等重型 harness 中，"开发 Flow"通常是自顶向下的层级梯子（Skill -> Agent -> Sub-agent -> MCP）。
但在 Pi 的极简核哲学（Minimal Core）下：

- **核内只保留最小循环（agent loop）与 8 个原子内置工具**（`read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`，默认激活 4 个）；
- 所谓"插件/扩展"（Extension），本质上是向循环暴露的既定**接缝（Seams）**挂载**正交动作（Axes）**；
- **想做成什么，其"诉求性质"决定了该用哪几条轴组合，而不是所有人都要爬同一个等级梯子**。

---

## 二、按性质分类的选型与推荐矩阵

开发前对照下表对号入座，选择最小代价的实现形态：

| 诉求性质 | 典型需求场景 | 推荐形态 | 核心扩展轴 | 官方活例锚点（`packages/coding-agent/examples/extensions/`） | 避坑与反模式 |
|---|---|---|---|---|---|
| **1. 行为守卫型 (Guards / Safety)** | 拦截危险 bash（如 `rm -rf`）、敏感路径防写、git 脏提交阻断 | 单 `.ts` 脚本 | **轴 2（事件钩子 - Seam 拦截）**<br>`tool_call` / `input` | `permission-gate.ts`<br>`protected-paths.ts`<br>`dirty-repo-guard.ts` | 禁忌：写一个"安全检查工具"让模型主动调用（模型会跳过）；守卫必须由宿主硬拦截（fail-closed，返回 `{ block: true }`，必要时带 `terminate: true`）。 |
| **2. 工具能力型 (Capabilities / Tools)** | 查内部数据库、调用私有 CLI、对接业务 API | 单 `.ts` 脚本 或 MCP | **轴 2.2（注册面 - `registerTool` / `registerMcpServer`）** | `hello.ts`<br>`truncated-tool.ts`<br>`tool-override.ts` | 禁忌：不加输出截断导致返回数万行爆掉 context；已有标准 MCP 服务时优先写入 `~/.pi/agent/mcp.json` / `.pi/mcp.json` 或调 `pi.registerMcpServer()`，不要重复造轮子。 |
| **3. 交互感知型 (Presentation / TUI)** | 状态栏显示 token / git 分支、终端通知、自定义折叠渲染 | 单 `.ts` 脚本 | **轴 5（UI 注入）+ 轴 1/3（命令/快捷键）**<br>`ctx.ui.setStatus` / `setWidget` / `agent_settled` | `status-line.ts`<br>`notify.ts`<br>`custom-footer.ts` | 禁忌：侵入 agent loop 决策或把 `agent_end` 当最终空闲信号（应用 `agent_settled`）；TUI 专用能力需先检查 `ctx.mode === "tui"`。 |
| **4. 模式工作流型 (Workflow / State Machine)** | 计划模式（Plan-mode）、任务待办（Todo）、子代理委派（Subagent） | 多轴组合单文件或目录 | **轴 1（命令）+ 轴 2（钩子）+ 轴 4（工具集切换）+ 轴 6（持久化）** | `plan-mode/`<br>`todo.ts`<br>`subagent/` | 禁忌：只把状态放在内存变量里，或只在 `session_start` 里扫 `getEntries()`；必须持久化并在 `session_start` 与 `session_tree` 上同时通过 `ctx.sessionManager.getBranch()` 重建当前分支状态。 |
| **5. 基础设施型 (Infrastructure / Backend)** | 远程 SSH 执行、微虚拟机沙箱、自定义模型提供商、虚拟模型路由 | 单 `.ts` 脚本或独立包 | **底层 Operations 替换 + 轴 7（Provider / VirtualModel 注册）** | `ssh.ts`<br>`gondolin/`<br>`custom-provider-anthropic/`<br>`jev-router.ts` | 禁忌：试图在每个内置工具上挂钩子硬改命令；应通过 `create*Tool` 的 `operations` 接口替换底层执行面，或用 `pi.registerProvider()` / `pi.registerVirtualModel()` 接管模型层。 |
| **6. 纯流程知识型 (Declarative / Zero-code)** | 团队代码风格要求、排错 Checklist、特定框架审查规约 | 纯 Markdown 资源包 | **声明式资源轴**<br>`SKILL.md` 或 Prompt 模板 | `.pi/skills/`<br>`.pi/prompts/` | 禁忌：为一段静态规范去写 TS 钩子硬改 `systemPrompt`；也不要指望 `SKILL.md` 里的 `allowed-tools` 生效（Pi 解析但忽略它，强约束必须用扩展实现）。 |

---

## 三、架构组合的三问裁决法则

当扩展跨越多个轴时（如模式工作流型扩展），必须自检三个问题（源自 `_digested/composition/10_extension_axes/10h_combinatorics.md`）：

1. **每条轴有没有独立存在的理由？**（非必需的命令或 UI 坚决不挂）。
2. **各条轴会不会冲突？**（如：钩子 A 锁定了只读工具，钩子 B 又恢复了写入工具）。
3. **去掉某条轴，功能是否发生严重退化？**（如果去掉持久化或 `session_tree` 重建，会话分支切换后状态错乱，则该轴为强必需）。

---

## 四、快速参考卡

### 关键路径与作用域

| 位置 | 作用域 | 典型用途 |
|---|---|---|
| `./.pi/extensions/` | 当前项目本地（需项目信任） | 项目专用的工作流、命令与代码规范拦截 |
| `~/.pi/agent/extensions/` | 当前用户全局 | 个人跨项目的日常工具（状态栏、全局快捷键、个人守卫） |
| `./.pi/skills/` 或 `.agents/skills/` | 当前项目本地（需项目信任） | 项目专用的纯 Prompt 技能指令 |
| `~/.pi/agent/skills/` 或 `~/.agents/skills/` | 当前用户全局 | 个人全局通用的 Prompt 技能 |
| `./.pi/mcp.json` | 当前项目本地（需项目信任） | 项目级 MCP Server 声明或对用户级 Server 的启停/暴露覆写 |
| `~/.pi/agent/mcp.json` | 当前用户全局 | 个人级 MCP Server 声明（含 OAuth / 凭据配置） |
| `settings.json` 的 `packages` 列表 | 项目或全局 | 通过 `pi install` 管理的 npm / Git / 本地多资源 Pi Package |

### 核心 CLI 调试指令

```bash
# 1. 临时加载单个扩展测试（不写入配置，scope=temporary）
pi -e ./my-extension.ts

# 2. 交互模式下修改代码后实时热重载（无需重启进程，保留当前对话上下文）
/reload

# 3. 排除全部扩展（含用户、项目与内置扩展）用于隔离基线行为
pi --no-extensions

# 4. 仅加载待测扩展（必要时显式带上某个内置扩展如 builtin:mcp）
pi --no-extensions -e builtin:mcp -e ./my-extension.ts

# 5. 非交互 JSONL 事件流排查（观察工具注册、调用与结果）
pi --mode json -p "测试提示词" -e ./my-extension.ts

# 6. 协议级 RPC 模式调试（自动化驱动交互对话框与扩展命令）
pi --mode rpc -e ./my-extension.ts
```

### 扩展能力速览（关键 `ExtensionAPI` 扩展面）

除基础事件（`ExtensionAPI.on` 目前共 41 个事件重载）与命令/快捷键/工具注册外，编写现代 Pi 扩展时最常配合使用的能力面包括：

| 能力面 | 核心 API | 典型用途 |
|---|---|---|
| **结构化工具输出** | `registerTool({ ..., outputSchema })`、`getAllTools()` | 声明结果 JSON Schema 并返回 `structuredContent`；`codemode` 脚本直接消费结构化数据，`getAllTools()` 可读出 `outputSchema`、`exposure`、`namespace`、`annotations` |
| **结构化提示词区段** | `before_agent_start` 中修改 `event.systemPromptOptions.sections` | 按 XML section 增量 diff 注入规则，避免覆写整段 `systemPrompt` 击穿 KV Prompt Cache |
| **会话外用量记账** | `pi.appendUsage({ kind, provider, model, usage, note? })` | 记录子代理或扩展内部模型调用的 token 与费用；不进入 LLM 上下文，但计入页脚、`/session` 与统计汇总 |
| **异步命名空间声明** | `pi.registerPendingNamespace(ns, ready)`、`pi.getPendingNamespaces()` | 声明尚在连接/初始化的工具命名空间；`codemode` 脚本可提前调用并等待就绪（最多 1 分钟） |
| **会话级 MCP 注册** | `pi.registerMcpServer(name, config)`、`unregisterMcpServer()`、`getMcpServers()` | 扩展在代码里动态挂载 MCP Server（与 `mcp.json` 同结构；同名时 `mcp.json` 优先） |
| **虚拟模型路由** | `pi.registerVirtualModel(model)`、`unregisterVirtualModel()` | 注册一个可选模型项，按每次请求动态路由到不同物理模型与思考级别（参见 `examples/extensions/jev-router.ts`） |
| **阻塞状态上报** | `ctx.ui.select/confirm/input(..., { blockedKind })`、`ctx.ui.custom(..., { blocked })` | 通过 OSC 7501 告知终端当前等待类型：`"permission"` / `"question"` / `"auth"` |

---

## 五、分篇索引

本专题由浅入深分为以下模块，按需阅读：

1. [**Part A：零仪式极速开发循环**](part-a-dev-loop.md) — 基于 `jiti` 免编译动态加载、`-e` 临时运行、`/reload` 热重载与真实排障手段。
2. [**Part B：五大性质的代码模板与最小活例**](part-b-paradigms-by-nature.md) — 守卫型、工具型、交互型、工作流型、声明式五类性质的最小标准实现（含 `typebox`/`pi-schema`、MCP、`getBranch()` 与现代 API 用法）。
3. [**Part C：复杂实战：多轴协同的审查门禁工作流**](part-c-composite-workflow.md) — 串联命令、工具集降权、结构化 `systemPromptOptions.sections` 注入、`outputSchema` 审批工具、状态栏与跨 `/tree` 持久化的端到端全流程案例。
4. [**工程化、自动化测试与防坑避险**](engineering-and-testing.md) — 基于 `harness.ts` 与 faux provider 的单测编写、Stale Context 精确触发边界与 `withSession` 模式、Fail-closed 纪律、同名冲突规则与 Package 打包发布。

---

## 关联研究与文献

- 概念判据：[`08_extension_vs_package/`](../08_extension_vs_package/answer.md)（Extension 运行时 vs Package 容器）
- 生态视野：[`09_package_ecosystem/`](../09_package_ecosystem/answer.md)（包品类分布与空白机会）
- 头部工程解剖：[`11_production_extension_repo_archetypes/`](../11_production_extension_repo_archetypes/answer.md)（生产级扩展的 KV Cache 保护、离线测试与诚实降级）
- 底层机制：[`_digested/extensions/`](../../_digested/extensions/README.md)（极简核与扩充轴）
- 组合解剖：[`_digested/composition/10_extension_axes/`](../../_digested/composition/10_extension_axes/README.md)

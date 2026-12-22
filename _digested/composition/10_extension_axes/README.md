# 10. Extension 八条轴总览

第一次写 Pi 扩展时，最容易陷入两个极端：要么以为只能注册个 `/命令` 和 prompt 差不多，要么想在一个 `.ts` 文件里塞进跨进程持久服务。Pi 的可扩展面实际上由两条正交坐标系组成：**轴 1–7（`10a`–`10g`）**全部接线在单进程 `ExtensionAPI` 上，回答“往运行循环哪个口子挂能力”；**轴 8（`10i`）**由独立的 Chord v2 运行时承担，回答“同一 feature 的不同部分跑在哪个 host 进程”。

![Extension 八条轴全景图（10a–10i）](../figures/extension-axes-map.svg)

### 先记住四个核心判断

- **单进程多轴共用同一个闭包与生命周期**：轴 1–7 的真正价值不是能力多，而是一个扩展文件就能同时注册命令、监听事件、切工具集、写 UI 和做分支持久化（案例见 `10h`）。
- **扩展不能改写 agent loop 拓扑**：循环在 `packages/agent/src/agent-loop.ts`，扩展只能通过 41 个事件钩子、上下文变换和工具结果干预执行；也无法绕过 `project trust` 闸门。
- **轴 8 与前七轴是横切关系**：Chord v2（`apps/roam`）把 `markdown-documents`（原 `notes`）之类单个 feature 拆成 `contract.ts` / `server.ts` / `worker.ts` / `web.tsx`，每个 facet 各自跑在所属 host 并支持按 host 热重载。
- **CLI 用户日常只碰前七轴**：定制单机 `pi` 时不需要配置 Chord facet；只有构建多进程、多端常驻应用时才进入轴 8。

## 深水区：八条轴对照、边界与阅读顺序

## 用户问题

Pi 的扩展系统被描述为“一个口子进、多种能力出”。但“多种能力”具体是什么？扩展到底能改变 agent 的哪些行为？哪些能力又超出了单进程扩展的边界？

## 八条轴

从 `extensions/02-Expansion/` 和 `packages/coding-agent/examples/extensions/` 中归纳出**七条**进程内能力轴（都在同一个 `ExtensionAPI` 上接线），再加上**第八根轴（进程 / 环境轴）**——它由独立的 Chord v2 运行时（`packages/chord`）承担，回答“代码跑在哪个 host 进程”，因此单列一张表。

**轴 1–7：coding-agent 单进程内往哪个口子挂能力**

| 轴 | 是什么 | 关键 API | 示例 |
|---|---|---|---|
| 1 | 注册命令 | `pi.registerCommand(name, options)` | `/ir`、`/tui`、`/plan` |
| 2 | 挂事件钩子 | `pi.on(eventName, handler)`（**41** 个事件） | `before_agent_start`、`tool_call`、`agent_settled` |
| 3 | 注册快捷键 | `pi.registerShortcut(keyId, options)` | `ctrl+alt+p`（plan-mode） |
| 4 | 工具集、暴露面与工具注册 | `pi.registerTool()`、`pi.setActiveTools(names)`、`pi.registerPendingNamespace()` | 只读讨论模式、MCP 暴露档位、`codemode` / `tool_search` |
| 5 | 注入/修改 UI 与渲染 | `ctx.ui.setWidget()`、`ctx.ui.setStatus(key, text)`、`ctx.ui.custom()`、`pi.registerMarkdownTransformer()`、`pi.registerToolRenderer()` | TUI widget、自定义编辑器/overlay、自定义渲染器 |
| 6 | 跨会话与分支持久化 | `pi.appendEntry(customType, data)`、`pi.appendUsage()` + `session_start` 重建 | plan-mode 进度、codemode store、外部用量入账 |
| 7 | 注册模型、虚拟路由与 MCP | `pi.registerProvider()`、`pi.registerVirtualModel()`、`pi.registerMcpServer()` | 私有网关、路由型虚拟模型、扩展注入 MCP 服务器 |

**轴 8：代码跑在哪个进程 / 环境（Chord v2，见 [10i](./10i_process_axis.md)）**

| 轴 | 是什么 | 关键 API | 示例 |
|---|---|---|---|
| 8 | 按 host 拆分同一 feature 的实现，各跑各的进程 / 环境并支持热重载 | `defineFacet()`、`createHost()`、`local()`、`remote()`、`defineDocument()`、`defineTable()`、`defineRegistry()`、`defineJob()`（`packages/chord`，store schema v4 / link protocol v5） | `apps/roam/plugins/markdown-documents/`（`server.ts` / `worker.ts` / `web.tsx`） |

**轴 8 与前七轴是横切关系，不是并列关系。** 前七轴回答“在当前运行循环里挂什么能力”，轴 8 回答“每个 facet 跑在哪个 host（server、session worker、browser page、sandboxed TUI）”。在 `apps/roam` 中，一个 folder plugin 同时拥有 `server.ts`、`worker.ts`（对接 `packages/durable` agent 工具/钩子/prompt）和 `web.tsx`（React/Elanor 页面），彼此仅通过 contract、registry 和 link protocol v5 通信。

> **术语区分**：`packages/coding-agent` 的单进程脚本称为 **extension**（工厂函数接收 `ExtensionAPI`）；`packages/chord` 与 `apps/roam` 的多 host 单元称为 **plugin / facet**（由目录内 `<kind>.ts(x)` 或 `package.json` 的 `chord.plugins` 发现）。两者是不同运行时的概念，详见 [10i](./10i_process_axis.md) 与 [`extensions/02-Expansion/2.5_second_axis_facets.md`](../../extensions/02-Expansion/2.5_second_axis_facets.md)。

## 一条扩展同时用多轴

**这是统一注入点（`harness/01-Architecture/1.2_single_injection.md`）的真正价值**——不是“能做到”，而是“在一个文件里、同一个生命周期、共享同一个 context”。

以 `.pi/extensions/import-repro.ts` 为例：

```typescript
export default function (pi: ExtensionAPI) {
    // 轴 1：注册 /ir 命令
    pi.registerCommand("ir", {
        description: "Import a session gist",
        handler: async (args, ctx) => {
            // 轴 6：写入 session 文件并切换会话
            // 轴 5：通过 ctx.ui.confirm() / ctx.ui.notify() 与用户交互
            ctx.ui.notify("Session imported", "info");
        },
    });
}
```

一个扩展、三条轴、一个文件。

## 前七条轴不能做的事（边界）——以及轴 8 的边界

| 不能做什么 | 原因 | 替代方案 |
|---|---|---|
| 修改 agent loop 的拓扑结构 | 循环在 `packages/agent/src/agent-loop.ts`，扩展只能挂钩子或修改上下文/工具结果 | 通过 `before_agent_start`、`context`、`turn_end`、`agent_before_settle` 影响执行 |
| 修改编译期内置工具联合类型 `ToolName` | 8 个内置工具是静态定义的 `ToolName` | 用 `pi.registerTool()` 注册扩展工具，或同名覆盖内置工具 |
| 绕过 project trust 闸门 | 项目扩展在 project trust 通过后才加载 | 全局或 CLI 扩展可通过 `project_trust` 事件接管决策逻辑 |
| 在单进程扩展里直接拆出跨进程持久服务 | `export default function (pi)` 绑定单一进程与单一 `ExtensionAPI` | 转向轴 8（`packages/chord` + `packages/durable`，参见 `apps/roam`） |

## 阅读顺序

最常用的三条轴：**轴 2（事件钩子）**、**轴 1（命令）**、**轴 5（UI 注入）**。建议按这个顺序读：

| 篇号 | 文件 | 优先级 |
|---|---|---|
| 10b | [10b_event_hooks.md](10b_event_hooks.md) | **必读**——41 个事件是 coding-agent 扩展系统的核心 |
| 10a | [10a_commands.md](10a_commands.md) | 必读——最简单的交互入口 |
| 10e | [10e_ui_injection.md](10e_ui_injection.md) | 推荐——让扩展可见并定制 TUI |
| 10d | [10d_toolset_switching.md](10d_toolset_switching.md) | 推荐——工具集、暴露档位、codemode 与延迟命名空间 |
| 10f | [10f_persistence.md](10f_persistence.md) | 需要分支/压缩持久状态与外部用量记账时读 |
| 10c | [10c_shortcuts.md](10c_shortcuts.md) | 需要自定义快捷键时读 |
| 10g | [10g_providers.md](10g_providers.md) | 需要私有模型、虚拟路由或扩展注册 MCP 时读 |
| 10h | [10h_combinatorics.md](10h_combinatorics.md) | 七条轴之后读——真实多轴案例与 Chord 插件对比 |
| 10i | [10i_process_axis.md](10i_process_axis.md) | **进阶**——第八根轴（Chord v2 进程/环境轴与 `apps/roam` 多 host 插件） |

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`ExtensionAPI` 与 41 个 `on()` 事件重载
- `packages/coding-agent/docs/extensions.md`：官方扩展文档
- `packages/coding-agent/examples/extensions/`：官方示例扩展集合
- `packages/chord/README.md`、`packages/chord/docs/plugin-authoring.md`、`apps/roam/docs/README.md`：轴 8（Chord v2 与 Pi Roam 插件架构）
- [`architecture-next/chord.md`](../../architecture-next/chord.md)：Chord v2 机制深挖

## 最小例证

**例证 1（一个文件用三轴）**：`.pi/extensions/import-repro.ts` 在单个文件里组合轴 1（`registerCommand("ir", ...)`）+ 轴 5（`ctx.ui.notify` / `confirm`）+ 轴 6（写入 session 文件并切换会话）。

**例证 2（用通用接缝拼出复杂工作流）**：`packages/coding-agent/examples/extensions/plan-mode/index.ts` 组合轴 1（`/plan` 命令）+ 轴 2（`before_agent_start` / `tool_call` / `agent_end` / `session_start`）+ 轴 3（`ctrl+alt+p`）+ 轴 4（`pi.setActiveTools`）+ 轴 5（`ctx.ui.setStatus` / `setWidget`）+ 轴 6（`pi.appendEntry`），全用通用 API 实现计划模式。

**例证 3（第八根轴是横切进程边界）**：`apps/roam/plugins/markdown-documents/`（原 `notes`）将单个 feature 拆成 `contract.ts`（共享数据契约）、`server.ts`（服务端存储与权限）、`worker.ts`（会话 worker 内的 agent 工具）、`web.tsx`（浏览器 React 视图），各 facet 在独立 host 中加载并可按 host 热重载。

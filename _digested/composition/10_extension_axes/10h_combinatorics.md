# 10h. 组合使用：一条扩展同时用多轴的真实案例解剖

单独看每一条轴都像零散 API，容易误以为要实现一个完整工作流（如 plan mode）就必须改核心。四个仓库真实案例展示的是同一套判断：**单进程内用最少几条正交轴拼出能力；只有跨进程边界出现时，才切到 Chord v2 按 host 拆 facet**。

- **轴数越少越稳**：`import-repro.ts` 只用 3 轴，`prompt-url-widget.ts` 只用 2 轴补充现成 prompt template，`plan-mode` 则用 6 轴通用 API 完整替代内置计划模式。
- **轴 8 不是把前七轴推翻**：`apps/roam/plugins/markdown-documents/`（原 `notes`）只是把同一 feature 拆成 `contract.ts`/`server.ts`/`worker.ts`/`web.tsx`，各 host 内依然按各自职责接线。
- **组合自检三问**：每条轴有独立理由吗？互相会覆盖（如反复 `setActiveTools`）吗？删掉某条轴体验真会退化吗？

## 用户问题

前七条轴与第八根进程轴分别看清楚了。但真实扩展往往同时使用多条轴。下面通过四个仓库内的真实案例，看多轴如何自然组合，以及轴 8（Chord v2）为什么采用另一套拆分方式。

> **计数口径说明**：前三个案例的多轴组合全部发生在 `packages/coding-agent` 的**单个进程、单个 `ExtensionAPI`** 中（轴 1–7）。第八根轴（进程 / 环境轴，见 [10i](./10i_process_axis.md)）横切多个 host，不计入单文件轴数，单独放在案例 4 对照。

## 案例 1：`import-repro.ts`（三轴）

**位置**：`.pi/extensions/import-repro.ts`

**解决问题**：CI 分析 issue 后把会话上传为 gist，开发者通过一条命令把会话拉到本地并继续排查。

### 使用的轴

| 轴 | 使用方式 | 为什么需要 |
|---|---|---|
| 轴 1：命令 | `pi.registerCommand("ir", ...)` | 用户按需输入 `/ir <gist-id>` 触发 |
| 轴 5：UI | `ctx.ui.notify(...)` + `ctx.ui.confirm(...)` | 展示进度与覆盖确认对话框 |
| 轴 6：持久化/会话控制 | 写入重写后的 session 文件 + `ctx.switchSession(...)` | 把导入结果落盘并无缝切入新会话 |

### 设计判断

因为是用户主动触发，不需要轴 2（事件钩子）；导入后继续常规开发，不需要轴 4（切工具集）。核心逻辑（gist 拉取、路径重写、校验）占主体，与 Pi 的接线只需几十行。

## 案例 2：`plan-mode/index.ts`（六轴）

**位置**：`packages/coding-agent/examples/extensions/plan-mode/index.ts`

**解决问题**：在 core 保持克制的前提下，用扩展拼出完整的只读探索 + 计划执行模式。

### 使用的轴

| 轴 | 使用方式 |
|---|---|
| 轴 1：命令 | `pi.registerCommand("plan", ...)` 与 `pi.registerFlag("plan", ...)` |
| 轴 2：事件 | `before_agent_start` 注入计划模式约束 + `tool_call` 校验 bash 只读白名单 + `agent_end` 采集 `[DONE:n]` 标记 + `session_start` 恢复状态 |
| 轴 3：快捷键 | `pi.registerShortcut("ctrl+alt+p", ...)` 快速切换 |
| 轴 4：工具切换 | `pi.setActiveTools(...)` 在只读工具与编码工具间切换 |
| 轴 5：UI | `ctx.ui.setStatus("plan-mode", ...)` + `ctx.ui.setWidget("plan-todos", ...)` |
| 轴 6：持久化 | `pi.appendEntry("plan-mode", ...)` 随分支与压缩保存待办进度 |

**关键观察**：整个计划模式完全由通用 API 拼成，没有引入任何“plan-mode 专用”的核能力——这正是 `extensions/01-Core/1.2_skipped_features.md` 所述的“用正交积木拼工作流”。

## 案例 3：`prompt-url-widget.ts`（两轴 + 会话元数据）

**位置**：`.pi/extensions/prompt-url-widget.ts`

**解决问题**：当用户输入 `/pr <URL>`、`/is <URL>` 或 `/sa <URL>` 时，自动调用 `gh` 抓取 PR / Issue / Advisory 的标题与作者，在 TUI 显示 widget 并自动命名会话。

### 使用的轴

| 轴 | 使用方式 |
|---|---|
| 轴 2：事件 | `before_agent_start` 识别展开后的 prompt URL 触发异步抓取；`session_start` 扫描会话历史重建 widget |
| 轴 5：UI | `ctx.ui.setWidget("prompt-url", ...)` 渲染带超链接的卡片（附带 `pi.setSessionName()` 命名会话） |

### 为什么不用轴 1（命令）

审查工作流本身已经由 `.pi/prompts/pr.md`、`.pi/prompts/is.md`、`.pi/prompts/sa.md` 覆盖。扩展只负责在提示提交前补上“异步查元数据并贴卡片”的运行时增强，与 prompt template 互补而不重复造命令。

## 案例 4：轴 8 的跨宿主拆分——`apps/roam/plugins/markdown-documents/`

**位置**：`apps/roam/plugins/markdown-documents/`（原 `notes`）

前三个案例把多条轴合在**一个文件、一个进程**里；Chord v2 的 folder plugin 则把同一 feature 按 **host 进程边界**拆成多个 facet：

| 维度 | 案例 1–3（coding-agent 轴 1–7） | 案例 4（Chord v2 / p4 轴 8） |
|---|---|---|
| 组合单位 | 一个 TS 扩展文件内的多条接线 | 一个插件目录下的多个 facet 文件（`server.ts`、`worker.ts`、`web.tsx`） |
| 共享边界 | 同进程内的 `pi` 对象与闭包状态 | 仅共享 `contract.ts`（`@earendil-works/pi-schema` 契约）与注册表 |
| 运行位置 | 单一 coding-agent 进程 | 服务端进程 + 每会话独立 Durable worker + 浏览器页面 |
| 热重载粒度 | `/reload` 重载当前会话扩展运行时 | Chord 按 host 逐个替换 facet 代码，存储与连接尽量保留 |
| 裁剪判断 | “去掉某条轴功能是否退化？” | “去掉某个 host 的 facet，其余 host 是否仍独立可运行？” |

**关键观察**：`notes` 插件的 `worker.ts` 内部依然向 Durable agent 贡献工具和 prompt（类似前七轴），`web.tsx` 依然渲染 UI，`server.ts` 依然管理持久化表与 ticks 权限——轴 8 不是替代前七轴，而是把它们放进各自应属的进程边界。详见 [10i](./10i_process_axis.md)。

## 组合成功的检查清单

在一个 coding-agent 扩展里组合多条轴时，问三个问题：

1. **每条轴有没有独立存在的理由？**（不是顺手堆 API）
2. **各条轴之间会不会互相打架？**（例如多个处理器反复覆盖 `setActiveTools` 或未区分 `ctx.mode`）
3. **去掉某条轴，体验是否明显退化？**（若不退化，优先减掉以降低维护成本）

## 锚点

- `.pi/extensions/import-repro.ts`（三轴组合实例）
- `.pi/extensions/prompt-url-widget.ts`（两轴增强 prompt template 实例）
- `packages/coding-agent/examples/extensions/plan-mode/index.ts`（六轴完整工作流实例）
- `apps/roam/plugins/markdown-documents/`（Chord v2 三宿主插件实例）
- `harness/01-Architecture/1.2_single_injection.md`：统一注入点分析

## 最小例证

**例证 1（轴 1 + 轴 5 的最简组合）**：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
    pi.registerCommand("now", {
        description: "Show current local time",
        handler: async (_args, ctx) => {
            ctx.ui.notify(`Current time: ${new Date().toLocaleTimeString()}`, "info");
        },
    });
}
```

轴 1（命令）+ 轴 5（UI notify），10 行完成一个自包含扩展。

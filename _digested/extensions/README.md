# extensions/ — pi 的扩充思路：极简核 + 靠扩展长能力

> **当前对齐基线**：pi-mono **`v1.11.0`**（tag `968e93846`）。核内保持 **8 个内置工具**（默认激活 4 个：`read`/`bash`/`edit`/`write`，另含 `grep`/`find`/`ls` 与 Windows-only `powershell`），配合 **4 个可替换内置扩展**（`builtin:codemode`、`builtin:mcp`、`builtin:tool-search`、`builtin:llama.cpp`）、**41 个 `pi.on()` 事件重载**、**78 个示例扩展**（`packages/coding-agent/examples/extensions/`），运行时参数校验由 `@earendil-works/pi-schema` 承接，第二扩展轴（进程/环境放置轴）由 Chord v2 插件模型承载（真实样本：`apps/roam` **44** 个内置插件与 `apps/p2` 48 个插件）。历轮基线变更见页尾 [`## 版本史`](#版本史)。

## 这是什么

一句话：**pi 的核（core）被刻意做到极小，产品里绝大多数能力都不是"核"，而是通过 extension 这一个口子扩充（expand）出来的。** 本目录就是把这句话讲清楚——不是讲扩展系统怎么运转（那是 `agent/`），也不是评它优不优秀（那是 `harness/`），而是讲 **pi 靠扩展"长能力"的这套思路本身**，以及它在 `packages/coding-agent/examples/extensions/` 里体现出来的扩充维度。

## 核心命题

pi 的 README 自己把立场说得很白：

> "Pi is a minimal terminal coding harness. … **Pi ships with powerful defaults but skips features like sub agents and plan mode.** Instead, you can ask pi to build what you want or install a third party pi package that matches your workflow."

`CONTRIBUTING.md` 开篇更硬：

> "**pi's core is minimal.** If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected."

把这些句子翻成结构事实，就是本目录的四个子议题：

1. **核有多小**（[`01-Core/`](01-Core/)）——核里只剩"跑循环的引擎 + 8 个摸文件/跑命令的最小工具 + 扩展系统这个骨架本身"。连 plan-mode、subagent 这种别的 coding harness 几乎必内置的功能，都被**故意不做**，放进了 `examples/extensions/`。
2. **扩充怎么发生**（[`02-Expansion/`](02-Expansion/)）——读完 70+ 个示例归纳出来的四条代码轴（拦截改写 / 注册 / 长相 / 持久化）+ 一条声明式资源轴（skills/prompt templates/themes/agent 定义，不写代码的扩充）。
3. **扩充靠什么套路成立**（[`03-Patterns/`](03-Patterns/)）——一个工厂函数、覆盖与复用、安全护栏。这是"极简核能长期不膨胀、又敢挂第三方代码"的原因。
4. **核外长出了什么、谁在管**（[`04-Ecosystem/`](04-Ecosystem/)）——官方包协议（`pi install`、npm `pi-package` keyword、pi.dev 目录、举报制治理）与生态快照：5300+ 包、core 留白功能全部被第三方补齐且多实现竞争（2026-09-21 快照）。

## 先建立一张心理图

pi 的"核"是一个**循环（agent loop）**，不是一堆功能：

```
session ──► input ──► before_agent_start ──► ┌─ agent loop（每轮）───────────┐
                                               │ context → provider → tools → │
                                               │ tool_result → 下一轮          │
                                               └───────────────────────────────┘
                                            ──► agent_end / agent_settled
                                            ──► compaction / fork / switch
```

- **留在核里的**：让这个循环转起来的最小件——消息图、session 树、provider 抽象、8 个内置工具、以及"让扩展能挂在循环上"的接缝本身。
- **被赶出去的**：所有"工作流"（plan-mode、subagent、todo、preset、git-checkpoint）、所有"护栏偏好"（permission-gate、protected-paths、dirty-repo-guard）、所有"长相"（minimal-mode、footer、header、snake）、所有"后端接入"（custom-provider、ssh、sandbox）。（"后端接入"品类 v1.0.3+ 起官方自己也在核外兑现了一个——`packages/env`（pi-env，**v1.2.0 起已随 release 发布**），以独立包而非扩展的形态，见 [03-Patterns/3.2](03-Patterns/3.2_override_and_reuse.md) 的官方新样本注。）

关键不是"pi 有很多扩展"，而是**这些被赶出去的东西，和核里的东西走的是同一条接缝（seam）**——一个 `pi` 对象（`ExtensionAPI`）、一个工厂函数（`export default function (pi) {}`）。这让"扩充"成为一种**可预测、可组合、可分发**的动作，而不是每次都要 fork 内部。

## 术语对照（中英，方便对代码）

| 中文 | 英文 / 代码 | 一句话 |
|---|---|---|
| 核 / 极简核 | core / minimal core | `CONTRIBUTING.md` 的 "pi's core is minimal" |
| 扩充 | extension / expansion | 靠扩展（extension）把能力"长"出来 |
| 扩展 | extension | 一个默认导出的工厂函数模块 |
| 接缝 | seam | 循环上可被扩展挂住的节点，即 `pi.on(...)` 的事件点 |
| 循环 | agent loop | `session → input → before_agent_start → … → agent_end` 的主循环 |
| 注册面 | register surface | `registerTool` / `registerCommand` / `registerShortcut` / `registerFlag` / `registerProvider` |
| 长相 | presentation / rendering | `renderCall` / `renderResult` / `setFooter` / overlay |
| 持久化 | persistence | `details` / `appendEntry` / session 树重建 |
| 同名覆盖 | same-name override | 注册与内置同名的工具替换内置 |
| 两阶段绑定 | two-phase binding | 加载期排队，`bindCore()` 时统一生效 |
| stale 保护 | stale-context guard | `invalidate()` / `assertActive()` 抛错 |
| fail-close | fail-closed | `tool_call` 异常不吞、阻断执行 |
| 原子动作 | atomic operations | 8 个内置工具 `read`/`bash`/`edit`/`write`/`grep`/`find`/`ls`/`powershell` |
| 工作流 | workflow | plan-mode / subagent / todo 这类偏好组装 |
| 护栏 | guard / guardrail | permission-gate 这类拦截 |
| 偏好 | preference | "价值依赖偏好"——进核 vs 扩展的判据关键词 |
| 开放集 | open set | 模型 provider / 执行后端这类"核枚举不完"的集合 |

## 本目录的边界（不重复什么）

| 目录 | 回答什么 | 本目录与它的关系 |
|---|---|---|
| [`agent/01-Anatomy/1.4`](../agent/01-Anatomy/1.4_Extension_System.md) | 扩展系统**怎么运转**（jiti 加载、事件扇出、两阶段绑定） | 引用，不重述 |
| [`agent/04-Harness/4.4`](../agent/04-Harness/4.4_Extension_Runner.md) | ExtensionRunner **怎么分发事件** | 引用，不重述 |
| [`harness/01-Architecture/1.2`](../harness/01-Architecture/1.2_single_injection.md) | 统一注入点是**取舍**（评价） | 引用，不重评 |
| [`harness/03-Discipline/3.1`](../harness/03-Discipline/3.1_core_minimal.md) | core-minimal 是**纪律**（评价） | 引用，本目录补"扩充维度"的具体地图 |
| [`harness/02-Boundaries/`](../harness/02-Boundaries/README.md) | 扩充的**边界**（哪些加不了） | 引用，不重复 |

一句话区分：`agent/` 讲**机制**，`harness/` 讲**评价**，本目录讲**思路**——"极简核 + 靠扩展长能力"这件事，在 examples 里长成了一张什么样的地图。

## 阅读路径

1. 先读 [`01-Core/`](01-Core/)：建立"核到底有多小、判据是什么"的基准。
2. 再读 [`02-Expansion/`](02-Expansion/)：四条扩充轴，每条都有具体示例锚点。这是本目录的主体。
3. 最后读 [`03-Patterns/`](03-Patterns/)：这些扩充为什么能既安全又便宜地成立。
4. 想看"这套思路跑起来之后世界长什么样"：[`04-Ecosystem/`](04-Ecosystem/)——官方包协议 + 生态快照 + 治理模式（数据带快照日期）。

## 写作定调

- 每篇默认顺序：`现象是什么` → `核心矛盾是什么` → `扩充思路是什么` → `影响是什么` → `源码/示例锚点` → `最小例证`。
- **锚点优先落在 examples 上**（用户指明的读源），机制细节回指 `agent/`。
- **硬事实 / 解释 / 推测分开标**：能从源码或 examples 核对的是"硬事实"，帮助理解的抽象是"解释"，作者意图推断是"推测"。
- 不 cheerleading：每条扩充轴都要说清"为什么它必须被赶出核"，而不只是"它能被扩展"。

---

## 版本史

- **v1.9.0–v1.10.0（sync-0018–0020）**：新增 pending namespaces 机制（`pi.registerPendingNamespace()` / `pi.getPendingNamespaces()`），`codemode` 的 `reachesTools` 改为返回 `[]`（Breaking，改为脚本内自行等待 pending namespaces）；`pi.appendUsage()` 与 `ToolDefinition.outputSchema` 进入现役注册面；Chord v2 第二轴切换为 `chord.plugins` 文件夹布局（不再每插件一个 `package.json`）、link 协议 v5、`Brand<B, N>` 类型品牌、页面 ES module base bundle 与 lazy chunks、`AppApi.files` 及 host package 另一路径构建拒止；`apps/p3` 删除，真实样本切至 `apps/p4`（31 个内置插件）与 `apps/p2`。
- **v1.7.0–v1.8.0（sync-0016–0017）**：新增 `pi.appendUsage()` 记录子代理等额外用量；MCP 客户端接入 `2026-07-28` 无状态协议修订版；Chord 授权单位换为 ticks、`defineDocument` 与 cached tables 落地。
- **v1.5.1–v1.6.1（sync-0012–0015）**：`Component.render()` 返回 `readonly string[]` 且 Container 缓存（v1.6.0 Breaking，[2.3](02-Expansion/2.3_presentation.md)）；`registerMarkdownTransformer` 增 `{ messageTypes }`（v1.5.1，[2.3](02-Expansion/2.3_presentation.md)）；对话框 `blocked`/`blockedKind` 程序状态（v1.5.1/v1.6.1，[2.3](02-Expansion/2.3_presentation.md)）；`ToolNamespace` 声明式分组与 `GrepOperations.readFile` 收窄（[2.2](02-Expansion/2.2_register_surface.md)）；Chord v2 转正、v1 删除（[2.5](02-Expansion/2.5_second_axis_facets.md)）。
- **v1.5.0（sync-0011）**：`KeybindingHints`（`keyText`/`keyHint`）进入 `ToolRenderContext`/`MessageRenderOptions`/`EntryRenderOptions`；运行时参数校验底座切至 `@earendil-works/pi-schema`（源码可继续写 TypeBox，新代码推荐 `import { Type } from "typebox"`）。
- **v1.0.0–v1.4.0（sync-0007–0010）**：v1.0.0 新增内置扩展 `builtin:{mcp,codemode,tool-search,llama.cpp}`，`pi-agent-core` 收缩为纯循环核；v1.2.0 引入 `before_agent_start` 判别联合、`reachesTools`、`ToolNamespace.aliases` 与独立包 `packages/env`（pi-env）。
- **v0.84.3–v0.86.1**：内置工具 7→8（新增 Windows-only `powershell`）；新增 transcript SystemMessage 持久化、forced prompt 投影、`user_bash` fail-closed、`pi.on()` 返回 unsubscribe 与 `cache_warming_decision`。

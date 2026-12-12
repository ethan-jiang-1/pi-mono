# _digested

## 这是什么

`_digested/` 是 pi-mono 的"消化层"：它不替代源码、README 或正式 docs，而是把源码里分散的入口、协议、事件、Agent loop 和集成边界重新整理成更容易进入的心智模型。

它服务的读者不是"已经熟悉项目的人"，而是第一次研究 pi-mono、想快速判断架构、运行路径、Agent 内核和外部嵌入可能性的人。目标是让读者先知道"这是什么、怎么跑、哪里重要、哪些说法不能误解"，再决定要不要深入源码。

Agent 内核入口：[`agent/`](agent/)

集成入口：[`integration/`](integration/)

扩充思路入口：[`extensions/`](extensions/)

理念证据入口：[`composition/15_pi_philosophy_evidence_map.md`](composition/15_pi_philosophy_evidence_map.md)

> **本轮局部复核范围**：理念 FAQ、配置哲学、设计因果正文/配图及相关导览核对到 `cb18c7cbc89d5becbb4ea2e490a6e7ad0e989f04`。这是局部事实与推理修正，不改变上方全库同步基线，也不保证其它专题所有锚点已更新。

## pi-mono 是什么

pi-mono 可以作为终端 coding agent 使用，也能通过 SDK/RPC 被其它产品驱动；本消化层将这一结构概括为 **library-first**，不将其当作官方逐字产品优先级或跨版本 API 稳定性承诺。这里要分开三个责任层：Agent 基础运行核；coding-agent 的 `AgentSession` 与 [`SessionManager` 会话树](../packages/coding-agent/docs/sdk.md#sessionmanager-api)；独立 experimental [`durable` 运行时](../packages/durable/README.md)。v1.0.0 迁出 agent 包的是内层 durable/harness 能力，**不是 coding-agent JSONL 会话持久化整体迁走**。

> **本轮（sync-0018–0020，2026-12-12）**：基线推进 v1.8.0 → **v1.10.0**（`23b38e60d`；merge `2c30940e1`，一跳跨 `v1.9.0`/`v1.9.1`/`v1.10.0` 三个 tag，零冲突，`npm run check` 全绿）。三条取证见 [`_change_log/`](_change_log/)（0018/0019/0020），计划见 [`_change_log/_plan-1-v1.10.0.md`](_change_log/_plan-1-v1.10.0.md)。要点：**apps 换代**（`p3`/`p3-mac`/`p3-windows` 删除，新增 `p4-mac`/`p4-windows`）；**p4 文档重组**（`process.md` 重写为 How we work，`chord-practices.md`/`kind-pattern.md`/`tutorial` 删除，新增 `developing.md`/`base.md`/`data.md` 等 10 项）；**chord 插件布局与类型系统换代**（插件改为仓库里的文件夹 `chord.plugins`、link 协议 v5、类型品牌、`clearStaleLock` 删除、页面 base bundle 改 ES module、host package 另一路径被拒）；**pending namespaces**（coding-agent/codemode/durable 三包，`pi.tool` v5，`codemode.reachesTools` Breaking）；**CI test 矩阵**从 4 档变 `os × name` 8 档（`scripts/test-suite.sh`、`test.sh` 参数化）；env 目录迁到平台路径；ai 的 `rank`/`label`、Google AI Ultra、GPT-6.3 Astra、`claudeCodeToolNames`。

> **上一轮（sync-0016–0017，2026-12-06）**：基线推进 v1.6.1 → **v1.8.0**（`867444aa6`；merge `c2da52d0b`，冲突 3 个文件（两个 CHANGELOG 是本地已重复的上游条目，together 测试是本地 drift 补丁被上游新版取代），`npm run check` 全绿）。两轮取证见 [`_change_log/`](_change_log/)（0016/0017）。要点：**chord 授权单位换代**（slice 15 的 `grantable`/`flags` → **ticks**，link 协议 1→2→3→4；`defineState` → `defineDocument`；cached tables、ordered members、facade；docs 5,022 行/31 章）；**durable** `FileSystem.flushDir` 必需、索引字符串存纯文本（SQLite schema 3）、pi-images 第二图像处理器；**`apps/p4` 出现**（target API，从 p3 base 逐字拷贝起步），p3 冻结、指南迁到 `apps/p4/docs/`，新增 p3-mac / p3-windows 两套原生壳；coding-agent 三条名字/默认值级 Breaking（`commandTransport`、`SessionManager.open` 目录语义、`openrouter-images` 换义）与 MCP `2026-07-28` stateless revision。apps 层详见 [`architecture-next/apps-p2-p3.md`](architecture-next/apps-p2-p3.md)。

当前基线（**v1.10.0**，tag `23b38e60d`，2026-12-12 merge `2c30940e1`）它由 **12** 个包组成一个 monorepo（v1.0.0 的 13 包基础上 +`env`；v1.2.0 又删除 `client`/`protocol`/`server` 三包，13+1−3 = 11；**v1.5.0 新增 `packages/schema`，11+1 = 12**；更早的 `web-ui`/`mom`/`pods` 已移除，`storage` 于 v0.84 并入 session-backends（该包于 v1.0.0 删除），`chord`/`durable` 于 v0.85.x–0.86.x 新增，`mcp`/`codemode`/`env` 于 v1.0.0–v1.2.0 新增，`schema` 于 v1.5.0 新增）；另有 **`apps/` 应用层**（`apps/p2`、`apps/p4`、`apps/p2-mac`、`apps/p4-mac`、`apps/p4-windows`；`p3`、`p3-mac`、`p3-windows` 已在 v1.9.0 删除；private 应用非 npm 发布面，**不计入包数**，见 [`architecture-next/apps-p2-p3.md`](architecture-next/apps-p2-p3.md)）：

| 包 | 职责 | 层级 |
|---|---|---|
| `packages/ai` | LLM 抽象层：模型定义、多 provider 适配、流式协议、消息类型（TranscriptContext）；v1.0.0 起 image/classifier 模型统一进 `Model`/`Provider` 面；v1.0.3 起 provider 名为 `azure`（双 API：Responses + Chat Completions） | 基础设施 |
| `packages/agent` | **最小核**（v1.0.0 收缩）：Agent、agent loop、proxy stream、类型——不含 session/harness/工具 | Agent 内核 |
| `packages/coding-agent` | 完整应用层：CLI/TUI/RPC/SDK、扩展系统、会话管理、内置工具、MCP/codemode/tool_search 内置扩展（**experimental services 已于 v1.2.0 删除**） | 应用外壳 |
| `packages/tui` | 终端 UI 库：组件系统、渲染引擎、输入处理、fullscreen 模式（v1.0.0 默认） | UI 框架 |
| `packages/durable` | **持久会话事实层**（v1.0.0 接盘）：Pico record contracts + Harness 运行时 + task graph + Memory/JSONL/SQLite/IndexedDB 四后端。**v1.4.0：`sleeping` 任务状态 + SQLite schema v2（不可回退）+ crash-loop guard + telemetry + 假时钟/wake`**；sqlite 驱动下沉到 `chord/sqlite`；**v1.6.0：可挂起工具（ToolPark sleep/wait）+ Signals + Gates + hooks 派生任务，`pi.tool` v4 / `pi.generation` v3（存储单向门）；v1.6.1 全 API tagged-union**；**v1.8.0：`FileSystem.flushDir` 必需 + 索引字符串存纯文本（schema 3）+ pi-images 第二图像处理器**；**v1.9.0–v1.10.0：codemode `api()` 与 `discoveryCatalog`、prompt/tool 增量发送、`FileSystem.openFileSearch`、`ToolRegistration.namespace`、pending namespaces（`ToolNamespace.pending`、`executeTool()` 的 `namespace` 选项）与 `pi.tool` v5**。`ExecutionEnv` 仍是 pi-env 的契约上游 | 新架构层 |
| `packages/chord` | 应用组合运行时：**v1.5.1 起 v2 是唯一运行时**（根 export = v2；v1 先移 `/old` 后整体删除，`/next` 子路径不复存在）。contracts/objects/registries、documents/derives/jobs（**v1.8.0 `defineDocument`**）、link/HTTP（默认拒绝）/workers（esbuild base 快照）/plugins、surfaces（web+TUI）、store（live/named queries、lists、**cached tables、ordered members**）、admission（**ticks**，v1.7.0 grantable/flags 已被取代）、sync（experimental）、telemetry。link 协议 **v5**（v1.9.0）；**v1.9.0 起插件是仓库里的文件夹（`chord.plugins`，按路径命名）、store 类型加品牌（`Brand<B, N>`）、worker 的 `runs` 变成 `{ digest, dir }`、`clearStaleLock` 删除；v1.9.1 页面 base bundle 改 ES module 并支持 lazy page modules；v1.10.0 构建拒绝 host package 的另一路径并新增 `AppApi.files`**。依赖 `pi-schema` + `pi-telemetry`；optional peers `esbuild`/`ws`/`react`。消费者：durable、env、apps/p2、apps/p4（**coding-agent 不依赖它**）。**详见 [`architecture-next/chord.md`](architecture-next/chord.md)** | 新架构层 |
| `packages/mcp` | **独立 MCP 客户端**（v1.0.0 新增）：传输中立核心 + stdio/Streamable HTTP + OAuth（零 pi 依赖）；v1.0.1+ 补 CIMD 与 DCR application_type | 集成 |
| `packages/codemode` | **QuickJS-WASM 沙箱**（v1.0.0 新增）：worker 线程跑模型写的 JS，注入工具暴露为 `tools.<name>(args)`；v1.0.1+ 输出封顶 + built-ins lockdown | 集成 |
| `packages/env` | **SSH 远程执行环境**（v1.2.0 起在 release 内，此前为 Unreleased）：durable `ExecutionEnv` 的跨机器实现——TS 客户端（Connection/RemoteExecutionEnv/ssh bootstrap）+ Rust daemon（8 目标交叉构建，SHA-256 命名部署），语义等价有 conformance/differential 合同 | 集成 |
| `packages/schema` | **校验底座**（新增，259 文件 / +41,224 / −0）：`@earendil-works/pi-schema`——vendored TypeBox formats + LICENSE，导出 `compile()` / `Validator` / `CoercingValidator`，子路径仅 `.` 与 `./formats`。**TypeBox 从此只提供源码写法，校验一律走它** | 基础设施 |
| `packages/telemetry` | **横切层**（v1.4.0）：vendor-neutral 的 span/metric/link/propagation 契约 + `TelemetryStore` + `/render`；ai/chord/durable 三包共用，chord 把 `Context.telemetry` 设为必需成员 | 辅助（横切） |
| `packages/evals` | eval harness | 辅助 |

> **v1.2.0 删除**（不在这 11 个之内）：`packages/protocol`（CBOR 二进制协议 + framing，experimental，`PROTOCOL_VERSION = 8`）、`packages/client`（传输无关的远程 session 客户端）、`packages/server`（实验性路由层 SessionRouter → session 服务）。三包及其 CHANGELOG 一并删除、不再发布，全库真实残留引用为 0（**精确说**：唯一命中是 `scripts/check-runtime-deps.test.mjs:30` 里一个测试夹具字符串 `"packages/server/package.json"` / `@earendil-works/pi-server`，用于验证"workspace 包存在但依赖未声明"时仍报错——是构造数据，非活依赖；`pi-protocol`/`pi-client` 则真正零命中）。

## 核心思想

这个目录的核心不是"多写几篇总结"，而是做三件事：

1. **把项目读薄。** 先把 pi-mono 压成少数关键心智模型：library-first 集成、两种 harness、Agent 内核与外壳分离、扩展系统、工具注册链、消息转换桥。
2. **把误解挡住。** 例如 pi-mono 没有 HTTP server 作为主要集成方式——SDK（`createAgentSession()` 进程内）和 RPC（JSONL over stdin/stdout 子进程）才是。`packages/agent` 是纯运行时，`packages/coding-agent` 才是带 TUI 的全应用。
3. **把研究变成入口。** 每一轮研究都应该沉淀成更好的读者路径：10 分钟快速判断、30 分钟 Agent 骨架、深潜专题，而不是只留下零散笔记。

## 这个目录的特点

- **读者优先。** 先回答陌生读者的问题，再放源码名和路径。
- **分层阅读。** 入口文档只讲判断和地图，深文档才讲 API、事件和源码细节。
- **事实和解释分开。** 能从源码、README、docs 核对的写成"硬事实"；帮助理解的抽象写成"解释"。
- **核心运行时和产品外壳分开。** TUI、CLI、Web-UI 都是客户端形态；Agent 内核（`packages/agent`）和会话管理（`packages/coding-agent/src/core`）才是宿主系统最可能复用的能力面。
- **只改 `_digested/`。** 这是研究层，不污染 upstream 源码和正式文档。

## 两种 Harness 不要混淆

pi-mono 里需要严格区分两种 harness：

| 名称 | 关心的问题 | 阅读入口 |
|---|---|---|
| 内部能力 harness | 扩展、工具、模型、快捷键、CLI flag、Skill、Prompt 如何进入 Agent loop | [`agent/04-Harness/README.md`](agent/04-Harness/README.md)（接线层总览）；机制细节见 [`agent/01-Anatomy/1.4_Extension_System.md`](agent/01-Anatomy/1.4_Extension_System.md) |
| 外部集成 harness | 另一个产品如何启动 pi-mono、创建 session、发请求、听事件、处理状态 | [`integration/`](integration/) |

前者是"给 Agent 补能力和护栏"，后者是"把 Agent 接进另一个宿主系统"。两者共享同一套源码事实，但读者问题完全不同。

> **关于 "harness" 的四层含义**：在 _digested/ 中 "harness" 一词有四种相关但不同的含义，注意区分：① **内部能力 harness**（内部接线层，见 agent/04-Harness/）——让扩展、Skill、工具进入 Agent loop 的机制；② **外部集成 harness**（integration/）——让外部宿主嵌入 pi-mono 的接入方式；③ **AgentHarness / AgentLane / durable Harness**——agent 包内为 session 级操作编排设计的内层契约；v0.86.1 时在 pi-agent-core 有 durable drive 完整实现，**v1.0.0 起整体移出 pi-agent-core**，由 `packages/durable` 的 Harness 承接（pico3 experimental kernel 已删除，无迁移）；④ **`harness/` 本目录对 pi 作为开源 coding harness 的**评价维度**。含义① 和 ③ 容易混淆：前者是"扩展怎么挂上循环"，后者是"循环怎么被宿主驱动"——它们是不同抽象层次。
>
> **第三种视角（`harness/`）**：上面两种 harness 是 pi 内部的**能力机制**。此外还有一个评价维度——pi 作为开源 coding harness，**结构优不优秀、好不好扩展、开发有没有纪律、对自己上面的 coding agent 自描述够不够**。这个评价维度放在 [`harness/`](harness/)，它不做机制解剖（引用 `agent/`），只做评价。

## 推荐阅读路径

### 10 分钟：快速判断能不能嵌入

1. 阅读本文件了解整体架构和两种 harness 区分
2. 看 [`integration/README.md`](integration/) 了解 SDK 和 RPC 两种集成路径
3. 确认 pi-mono 是 library-first：`createAgentSession()` 返回一个 `AgentSession` 对象供宿主驱动

目标：能说清楚 SDK、RPC、AgentSession、Agent、事件订阅、tool allowlisting 之间的关系，知道没有 HTTP server 这一集成路径。

### 30 分钟：建立 Agent 骨架

1. [`agent/01-Anatomy/`](agent/01-Anatomy/) — 静态结构：Agent 信息、消息图、工具注册、扩展系统
2. 源码深潜：`packages/agent/src/agent.ts`（Agent 类）、`packages/agent/src/types.ts`（AgentLoopConfig）、`packages/coding-agent/src/core/sdk.ts`（createAgentSession）

目标：能看懂 Agent 是怎样通过 AgentLoopConfig 把所有行为点暴露给宿主的，以及 coding-agent 层是如何组合 agent 内核 + 扩展 + 会话管理生成一个可用的 session。

### 深入专题：按问题进入

- 想理解 Agent 内核和消息循环：[`agent/`](agent/)
- 想理解外部宿主怎么接：[`integration/`](integration/)
- 想理解"极简核 + 靠扩展长能力"的扩充思路：[`extensions/`](extensions/)（核有多小 / 扩充四轴 / 扩充套路 / 生态与治理）
- 想理解扩展系统怎么注入能力：`agent/01-Anatomy/1.4_Extension_System.md`
- 想理解工具怎么注册、怎么执行：`agent/01-Anatomy/1.3_Tool_Registry.md`
- 想理解 Agent 内层 harness 骨架（AgentLane 契约、AgentHarness 骨架、它在 library-first 中的角色）：`agent/04-Harness/4.1_AgentHarness.md`
- 想评价 pi 的结构优不优秀、好不好扩展：`harness/01-Architecture/`（1.1–1.4）+ `harness/02-Boundaries/`（2.1–2.4）
- 想看 pi 开发有没有策略/纪律、自描述够不够：`harness/03-Discipline/`（3.1–3.4）+ `harness/04-Self-Description/`（4.1–4.4）
- 想理解 Pi 自身的测试哲学、五级金字塔与零 Token 自动化测试体系：[`test-strategy/`](test-strategy/)
- 想理解会话轨迹如何成为 model-visible 状态的事实源（不变量、session JSONL 形态、faux 表达力、录制回放 DIY 与 DSH 对照）：[`trajectory/`](trajectory/)

## 研究背后的期望

做这些研究的最终目的，是把 pi-mono 从"一个可以替代 Claude Code 的终端 AI coding agent"，读成一个可以被评估、被解释、被集成、被二次利用的平台能力。

当前最关心的方向是**外部集成 harness**：也就是不直接使用终端 TUI，而是用合适的接入方式把 pi-mono 的 agent 运行时能力接到其他宿主系统里。SDK（进程内）和 RPC（子进程 JSONL）是两条已经存在的集成路径。

2026-08-24 起新增一个评价维度（[`harness/`](harness/)）：不只问"怎么接进去"，还问"pi 本身作为开源 coding harness 结构优不优秀、好不好扩展、开发有没有纪律、对上面的 coding agent 自描述够不够"。

换句话说，`_digested/` 不只是读源码笔记；它也在回答一个更实际的问题：**pi-mono 能不能成为别的产品里的 agent 引擎，应该怎么接，边界在哪里，以及它作为一个开源 harness 平台到底成色如何。**

## 事实锚点

关键事实主要来自这些源码：

- Agent 运行时：`packages/agent/src/agent.ts`、`packages/agent/src/types.ts`、`packages/agent/src/agent-loop.ts`
- LLM 抽象层：`packages/ai/src/types.ts`
- SDK 入口：`packages/coding-agent/src/core/sdk.ts`
- AgentSession：`packages/coding-agent/src/core/agent-session.ts`
- 扩展系统：`packages/coding-agent/src/core/extensions/types.ts`、`loader.ts`、`runner.ts`
- 工具系统：`packages/coding-agent/src/core/tools/index.ts`、`tool-definition-wrapper.ts`
- RPC 模式：`packages/coding-agent/src/modes/rpc/`

## 子目录

| 目录 | 聚焦 | 一句话 |
|------|------|--------|
| `agent/` | Agent 内核解剖 | 静态结构、运行时、内存管理、harness 机制 |
| `integration/` | 外部集成 | SDK/RPC 两种接入路径、事件模型、recipes |
| `harness/` | 平台评价 | 结构优不优秀、好不好扩展、开发纪律、自描述；[05-Design-Causality/](harness/05-Design-Causality/README.md) 补设计因果层（知识外置分级、形状因果、摩擦差、反馈三环） |
| `orchestration/` | 工作编排 | 驾驶座视角的原语阶梯：双队列/loop 钩子/扩展/todo/plan-mode/subagent/codemode/MCP/durable，选择决策与诚实空白 |
| `extensions/` | 扩充思路 | 极简核 + 靠扩展长能力：核有多小、扩充四轴、扩充套路 |
| `composition/` | 配置哲学与用户决策 | 从设计哲学到配置决策的完整映射——五层框架、七条轴、AGENTS.md 设计艺术 |
| `architecture-next/` | 新架构层（v0.85.x–1.4.0 演进） | chord/durable：组合运行时、持久化事实层（v1.0.0 接盘 harness/session/storage）。**路由交换机（server/client/protocol）已于 v1.2.0 删除**，该页保留为删除记录 |
| `test-strategy/` | 官方测试体系与工程纪律 | 强隔离沙箱、五级金字塔、Faux 驱动、TUI 无头、持久层恢复与评测分轨 |
| `trajectory/` | 会话轨迹 | transcript 即 model-visible 状态：不变量链、session JSONL 形态、faux 表达力、录制回放 DIY（含 DSH 对照） |
| `_change_log/` | 上游同步记录 | 每次 upstream 版本同步的变更摘要和影响评估 |

## 与同级目录的关系

| 目录 | 本质 | 受众 |
|------|------|------|
| **`_digested/`** | 源码消化，机制剖析 | 想彻底搞懂背后发生了什么的人 |
| `../_faq_on_digested/` | 基于消化材料的二次研究 | 我自己（产出者） |
| `_change_log/` | 上游版本追踪 | 维护者 |

## 用法

- **分析产物**：所有 markdown 分析文档放入对应子目录。
- **事实标记**：新增导览尽量区分"硬事实 / 解释 / 推测"，避免把未来方向写成已经发生。
- **新增专题**：如果需要新的分析维度，创建新的子目录即可。
- **版本追踪**：upstream 发布新版本后，在 `_change_log/` 中写 sync record，然后按影响评估更新受影响的专题文档。
- **严禁**：不要编辑 `_digested/` 之外的任何文件，除非任务明确要求。

---

## 版本史

> **当前源码基线**：pi-mono **`v1.10.0`（tag `23b38e60d`）**。2026-12-12 完成第十四轮同步（v1.8.0 → v1.10.0 跨 **3 个 tag**：1539/131/209 = **1,879 commits**，v1.9.0 段 3,384 文件 **+390,605/−227,048**、v1.9.1 段 923 文件 **+57,076/−7,170**、v1.10.0 段 1,966 文件 **+70,400/−30,105**；merge tag `v1.10.0` 进 `ethan` 为 `2c30940e1`，零冲突）——五个主要判断：① **apps 换代**（`p3`/`p3-mac`/`p3-windows` 删除，新增 `p4-mac`/`p4-windows`；`packages/` 仍 12 个）；② **p4 文档重组**（`process.md` 由 `Doing a package` 重写为 `How we work`，`chord-practices.md`/`kind-pattern.md`/`tutorial` 删除，新增 `developing.md`/`base.md`/`data.md`/`harness.md`/`page.md`/`plugins.md`/`apps.md`/`sessions.md`/`things.md` 与 `recipes/` 目录；新流程是「小步直推 main → 部署到测试 Pi → 真人上手 → 再评审回合」，计划先行、阶段标签与 Sign-off 不再存在）；③ **chord 插件布局与类型系统换代**（插件改为仓库里的文件夹 `chord.plugins`、link 协议 v5、store 类型品牌、worker `runs` 变 `{ digest, dir }`、`clearStaleLock` 删除、v1.9.1 页面 base bundle 改 ES module、v1.10.0 拒绝 host package 的另一路径）；④ **pending namespaces**（coding-agent `registerPendingNamespace()`、codemode `pendingNamespaces`、durable `ToolNamespace.pending` 与 `pi.tool` v5；`codemode.reachesTools` 变 Breaking）；⑤ **CI 与发布面**（`ci.yml` 的 test 矩阵从 4 档变 `os × name` 8 job、macOS 走 `test.sh`、`scripts/test-suite.sh`；`preview-packages` cleanup 改 `delete` 事件；`p2-cloud-bundle.yml` 删除、`p4-mac.yml` 新增；`check-entry-graphs` 的 `./images/fit` 预算 100→102；release skill 新增 p4-mac daemon pin 步骤）。另：env 1.10.0 把目录迁到平台路径、ai 1.9.0/1.10.0 加 `rank`/`label`、Google AI Ultra、GPT-6.3 Astra 与 `claudeCodeToolNames`；`things-decisions.md` 记到第 247 条。详见 [`_change_log/0018-v1.8.0-to-v1.9.0.md`](./_change_log/0018-v1.8.0-to-v1.9.0.md)、[`0019`](./_change_log/0019-v1.9.0-to-v1.9.1.md)、[`0020`](./_change_log/0020-v1.9.1-to-v1.10.0.md) 与计划 [`_plan-1-v1.10.0.md`](./_change_log/_plan-1-v1.10.0.md)。
> **上一基线**：pi-mono **`v1.8.0`（tag `867444aa6`）**。2026-12-06 完成第十三轮同步（v1.6.1 → v1.8.0 跨 **2 个 release**：781/1368 = **2,149 commits**，3,156 文件 **+400,040/−33,248**；merge tag `v1.8.0` 进 `ethan` 为 `c2da52d0b`，冲突 3 个文件、全部取上游）——五个主要判断：① **chord 授权单位换代**（slice 15 `grantable`/`flags` → v1.8.0 **ticks**，link 协议 1→2→3→4；`defineState`→`defineDocument`；cached tables/ordered members/facade；design.md 5,022 行 31 章）；② **durable 契约加两条**（`FileSystem.flushDir` 必需、索引字符串纯文本 = SQLite schema 3）并新增 pi-images 第二图像处理器；③ **p4 出现、p3 冻结**（p4 从 p3 base 逐字拷贝起步，端口 8799；p3 的 target API 与全部指南迁到 `apps/p4/docs/`；新增 p3-mac SwiftUI 与 p3-windows WinUI 3）；④ **coding-agent 三条名字/默认值级 Breaking**（`commandTransport` env 传命令、`SessionManager.open` 的目录语义、`openrouter-images` 改名/换义）+ MCP `2026-07-28` stateless revision + `pi.appendUsage()`；⑤ **图像/决策协议面成型**（`pi-image` 成第三种通用请求协议；`Usage.imageOutput`/`cost.imageOutput`）。Discovery（0016/0017）先行，Execution 随后完成全语料消化。详见 [`_change_log/0016-v1.6.1-to-v1.7.0.md`](./_change_log/0016-v1.6.1-to-v1.7.0.md) 与 [`0017`](./_change_log/0017-v1.7.0-to-v1.8.0.md)。
> 
> **更早基线**：pi-mono **`v1.6.1`（tag `ef4a1cfcc`）**。2026-11-26 完成第十二轮同步（v1.5.0 → v1.6.1 跨 **4 个 release**：373/22/368/115 = **878 commits**，4,598 文件 **+425,371/−51,106**；merge tag `v1.6.1` 进 `ethan` 为 `a1e6c97e6`，零冲突）——五个主要判断：① **chord v2 转正、v1 删除**（根 export 换 v2；"双运行时并存"表述全库作废，`docs/next`→`docs`；slices 9–14 落地：telemetry/surfaces（web+TUI）/plugin model/app kit/sync/live+named queries/admission）；② **`apps/` 层出现**（p2 = chord 插件式自托管 Web UI 原型"will be gone soon"但仍每 release 大改；p3 = Pi Roam"one Pi per person"方向，guides+slices+bench 完整工程；p2-mac Swift spike）；③ **durable 可挂起工具**（ToolPark sleep/wait + Signals + Gates + hooks 派生任务；`pi.tool` v4 / `pi.generation` v3 存储单向门；示例 38–46）；④ **1.6.1 tagged-union 扫荡**（AGENTS.md 新规则同 release 代码落地：durable 7 + chord 4 + coding-agent 1 条 Breaking；`CommitResult`/`ToolPark`/`SignalState` 等全改 `{ kind }`，`submit(tx)`→`admit(tx)`）；⑤ **集成面重排**（MCP OAuth/工具命名/结果 schema 下沉 `packages/mcp`；`pi auth login/logout` CLI；`pi-decision` 决策协议 + codemode `models.classify()`；Anthropic message threads 默认面扩大；v1.6.1 notices 四开关拆分）。Discovery（0012–0015）先行，Execution 随后完成全语料消化。详见 [`_change_log/0012-v1.5.0-to-v1.5.1.md`](./_change_log/0012-v1.5.0-to-v1.5.1.md) 等四篇。
>
> **上一基线**：`v1.5.0`（tag `f9a263655`）。2026-11-02 完成第十一轮同步（`4a080252f`（= v1.4.0 tag）→ release tag `f9a263655`，308 commit，**1,578 文件 +211,745/−14,707**，是上一轮体量的 4–6 倍）——五个主要判断：① **`pi-schema` 是底层依赖接管**（新包 `packages/schema`，259 文件 / +41,224 / −0）：vendored TypeBox formats + LICENSE、`compile()`/`Validator`/`CoercingValidator` 三件套，只导出 `.` 与 `./formats`，**TypeBox 从校验器位置上退场**——但扩展源码写法不变（`import { Type } from "@earendil-works/pi-ai"` 仍可用），变的是校验一律走 pi-schema，于是 `Format.Set()` 注册的自定义 format 不检查（**标准 format 仍校验**）、`Type.Refine()` 不跑、codec 不解码，反向纯 JSON Schema 工具（含 MCP）**获得**强制转换；② **chord 是双运行时并存，不是升级**——`@earendil-works/chord/next` 首次出现在 exports（**146** 个 `src/next` + **29** 个 `src/next-node` 的 `.ts` 文件），v1 同时也在变（pi-schema 换底座、watch 换形：`retired` 变字段、`WatchCall` tagged union、`cancel()`→`abort()`、`retire()` 删除、`endAfterDelivery()` 新增）；③ **durable 的 34 条 Breaking 是一条故事线的四个面**（占全仓 41 条的 83%）：提交模型（`Storage.commit(batches, receive, ctx)`）、观察模型（`watchEvents()` 整套删除，改 `ConversationView` 窗口化）、watch 换形（`FileChange` 改名）、持久化时机（`progress.persistWithinMs` 默认 **1,000 ms**，崩溃最多丢约 1 秒流）；④ **模型目录换了生成源**（`scripts/generate-models.ts` 删除 → `packages/ai/catalog/`，models.dev v2），投递契约（`MINIMUM_PI_VERSION`）不变；⑤ **规则语义变化两处**：`npm run build` 从"禁用"变成"需要 `dist/` 时按需跑、但不得拿它做类型检查"，`AGENTS.md` 新增 `## Chord v2 Code Style` 一章。本轮**不追** post-tag 的 270 commit（含 p2 web UI 重构），留给 0012。详细影响评估见 [`_change_log/0011-v1.4.0-to-v1.5.0.md`](./_change_log/0011-v1.4.0-to-v1.5.0.md)，摘要见 [`_summary-v1.5.0.md`](./_change_log/_summary-v1.5.0.md)。
> >
> **上一基线**：`v1.4.0`（tag `4a080252f`）。2026-10-26 完成第十轮同步（`06a466935`（v1.2.0 tag）→ `4a080252f`，跨 v1.3.0/v1.4.0 两个 minor，144 commit，**477 文件 +33,481/−10,733**）——五个主要变化：① **chord 在 v1.3.0 完成第二次收口**（`Handle`→`Ref`、`epoch`→`codeVersion`、`eager`→`lifetime`、principal/placement 由应用注入、`ctx.get` 变 async、`PROTOCOL_VERSION` 从"没有"直接到 **4**），v1.4.0 再补 `Context.telemetry` 与 `chord/sqlite`；② **durable 把"等待"持久化**为 `sleeping` 任务状态（删除 `TaskRuntime.sleep()`），SQLite schema 升到 **2** 且**不可回退**（1.3.0 打不开迁移后的库），并新增 crash-loop guard、IndexedDB 后端、telemetry、假时钟与 `wake()`；③ **telemetry 升为横切层**：ai/chord/durable 三包共用，chord 把 `Context.telemetry` 设为必需成员；④ **模型目录成为运行时数据面**：catalog 直接服务已发布客户端，发布前用 `check-model-catalog-compat.mjs` 对最新 release 的 pi-ai 做类型校验，`MINIMUM_PI_VERSION` 升到 1.2.1，release 改为"先 pin 最新目录再构建"；⑤ **client identity 统一**（UA 变 `pi/<version> (...)`、attribution 迁入 ai、`getPiUserAgent()` 删除）。详细影响评估见 [`_change_log/0010-v1.2.0-to-v1.4.0.md`](./_change_log/0010-v1.2.0-to-v1.4.0.md)，摘要见 [`_summary-v1.4.0.md`](./_change_log/_summary-v1.4.0.md)。
> >
> **更早基线**：`v1.2.0`（tag `06a466935`）。2026-10-14 完成第九轮同步（区间起点 `98d2e1947`（= v1.0.3+23，**不是** v1.0.3 tag）→ release tag `v1.2.0`，139 commit，+53,199/−39,113）——三个主要结构性变化：① **experimental server/client/protocol 三包整体删除**（`packages/` 13 → 11，全库真实残留引用为 0（**精确说**：唯一命中是 `scripts/check-runtime-deps.test.mjs:30` 里一个测试夹具字符串 `"packages/server/package.json"` / `@earendil-works/pi-server`，用于验证"workspace 包存在但依赖未声明"时仍报错——是构造数据，非活依赖；`pi-protocol`/`pi-client` 则真正零命中）；`coding-agent` 同时移除对 `@earendil-works/chord` 的依赖）；② **chord 经 chord2 重写**为 typed host runtime，旧 facet/service API 与 `./bundler` 子路径全删；③ **durable 从"任务运行时"扩为"工具执行内核"**（嵌套调用、structured output、内建 codemode、`documentRetentionMs`），且 **Storage 失败语义反转**——任何 `Storage` 方法（含读）抛错现在都失败并关闭 Session。另：`packages/env` 由 Unreleased 转入 release；配置 schema 发布到 `https://pi.dev/schemas/*`。详细影响评估见 [`_change_log/0009-v1.0.3-to-v1.2.0.md`](./_change_log/0009-v1.0.3-to-v1.2.0.md)，摘要见 [`_summary-v1.2.0.md`](./_change_log/_summary-v1.2.0.md)。
>
> **v1.2.0 同步后的覆盖矩阵复核（2026-10-14）**：在 0009 同步之后，另做了一次**不依赖 commit 叙事**的全库对齐——按"上游区域 × 归属页"建立覆盖矩阵，并对区间 `98d2e1947..v1.2.0` 的 96 个新增文件 / 179 个删除文件 / 修改文件做三路筛：**新增无归属**（在概念层与目录层均未发现真缺口，故未新开 MD）；**已删除未标注**（发现并修复 1 处——`agent/04-Harness/4.6_Tool_Edit_Write.md` 把 v1.0.0 已删的 `agent/src/harness/tools/` 整树当作现役，已按姊妹页 4.5 的做法补删除线与横幅）；**硬事实漂移**（机械复核 67 条行数断言，失配由 32 降至 0；另修正 8 处行号漂移、4 处 `file:///Users/...` 机器本地链接）。同时**订正了两条此前写入的错误结论**（"新增 Claude Haiku 5.5 / GPT-6 Luna 分类器"——本区间模型目录实为零新增）。记录见 [`../_pi_extension_agent_ready_development/_coverage/00-corpus-maintenance.md`](../_pi_extension_agent_ready_development/_coverage/00-corpus-maintenance.md) 的 0010 条。
>
> **更早基线**：`v1.0.3`（tag `d78dc83d6`）。2026-10-06 完成第八轮同步（v1.0.0→v1.0.3，79 commits，+17,127/−4,908——1.0.0 大收缩后的第一个纯建设周期）：① **pi-env 单日成包**（post-v1.0.3，Unreleased——**v1.2.0 起已随 release 发布**）：`@earendil-works/pi-env` SSH 远程执行环境——durable `ExecutionEnv` 的跨机器实现（TS 客户端 + Rust daemon，语义等价 conformance/differential 合同）；② **durable ExecutionEnv 大扩**（v1.0.3，4 条接口 Breaking）：argv exec、输出窗口 window/skipped、scanLines、FileSystem.watch；③ `--tools` 语义重做（allowlist 选声明面、exposure 管可达面、`--no-mcp`）；④ **azure provider 改名**（`azure-openai-responses`→`azure`，双 API dispatch，本轮唯一 release Breaking）；⑤ **npm-shrinkwrap 删除**（0007 预测兑现，钉依赖改由 install-lock 承接）+ Nix flake/stable 分支。详细影响评估见 [`_change_log/0008-v1.0.0-to-v1.0.3.md`](./_change_log/0008-v1.0.0-to-v1.0.3.md)。行号复核以 0008 影响表为准。
>
> 历轮记录：v0.75.3→v0.83.0 见 [`_change_log/0002`](./_change_log/0002-v0.75.3-to-v0.83.0.md) 与 [`_plan-1`](./_change_log/_plan-1-v0.83.0.md)；v0.83→v0.84.2 见 [`_change_log/0003`](./_change_log/0003-v0.83.0-to-v0.84.2.md) 与 [`_plan-2`](./_change_log/_plan-2-v0.84.2.md)；v0.84.2→v0.84.3 见 [`_change_log/0004`](./_change_log/0004-v0.84.2-to-v0.84.3.md)；v0.84.3→v0.84.4 见 [`_change_log/0005`](./_change_log/0005-v0.84.3-to-v0.84.4.md)；v0.84.4→v0.86.1 见 [`_change_log/0006`](./_change_log/0006-v0.84.4-to-v0.86.1.md) 与 [`_summary-v0.86.1.md`](./_change_log/_summary-v0.86.1.md)；v0.86.1→v1.0.0 见 [`_change_log/0007`](./_change_log/0007-v0.86.1-to-v1.0.0.md) 与 [`_summary-v1.0.0.md`](./_change_log/_summary-v1.0.0.md)；本轮 v1.0.0→v1.0.3 见 [`_change_log/0008`](./_change_log/0008-v1.0.0-to-v1.0.3.md) 与 [`_summary-v1.0.3.md`](./_change_log/_summary-v1.0.3.md)。

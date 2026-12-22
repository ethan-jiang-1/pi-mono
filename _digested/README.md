# _digested

第一次打开 `pi-mono` 仓库，最容易踩的误判是把注意力全押在 `packages/coding-agent` CLI 上，却忽略仓库里另一套体量更大的多进程持久运行时。`pi-mono` 实际上由**两条并行技术栈**组成：一条是单机 CLI / SDK / RPC 栈，另一条是面向常驻服务与原生桌面壳的 `chord v2 + durable + pi-env → apps/roam` 栈。

> **唯一基线声明**：pi-mono **`v1.11.0`（upstream tag `968e93846`；merge `d804666bf9`）**。机器提取的硬事实快照见 [`_evidence/repo-facts.v1.11.0.json`](_evidence/repo-facts.v1.11.0.json)。历轮同步流水见文末 [版本史](#版本史)。

![pi-mono 全仓双技术栈全景：12 个包 + 5 个应用](figures/monorepo-dual-stack.svg)

先记住四条反直觉的边界：

- **`coding-agent` 不依赖 `chord` 和 `durable`**：它是独立的 CLI/TUI/RPC/SDK 栈，内置没有 HTTP server 集成路径——嵌入要么走进程内 SDK，要么走 JSONL 子进程 RPC。
- **仓内现役主力不在 CLI，而在 `apps/roam` 家族**：`apps/roam`（`@earendil-works/pi-roam`，4,734 文件 / 4,316 `.ts/.tsx`）+ `apps/roam-mac`（275 文件）+ `apps/roam-windows`（185 文件）已成为仓内规模最大的锁步发布应用栈；`packages/chord`（386 src / 342 tests）也远超 `packages/coding-agent`（272 src）。
- **包边界不是约定，而是测试锁死的**：`packages/agent` 是 6 文件纯循环核（不含 session/harness/工具）；`packages/codemode` 零 pi 依赖（不依赖 `pi-schema`）；`packages/schema` 被仓内精确 6 个包依赖。
- **“harness” 在仓内有四层含义**：下文单独列表拆解，阅读源码前先对齐词义以免跨目录串台。

---

## 深水区：全仓地图、阅读路径与门禁

## 这是什么

`_digested/` 是 pi-mono 的“消化层”：它不替代源码、README 或正式 docs，而是把源码里分散的入口、协议、事件、Agent loop、跨进程运行时与产品应用层重新整理成更容易进入的心智模型。

它服务的读者是第一次研究 pi-mono、想快速判断架构、运行路径、Agent 内核、外部嵌入可能性与现代应用演进重心的人。目标是让读者先知道“这是什么、怎么跑、哪里重要、哪些说法不能误解”，再决定深入哪一块源码。

- Agent 内核与基础设施入口：[`agent/`](agent/)
- 外部集成入口：[`integration/`](integration/)
- 扩充思路入口：[`extensions/`](extensions/)
- 新架构与现代主力产品入口（`apps/roam` / Chord v2 / Durable / `pi-schema` / `pi-env`）：[`architecture-next/`](architecture-next/)
- 理念证据入口：[`composition/15_pi_philosophy_evidence_map.md`](composition/15_pi_philosophy_evidence_map.md)

## pi-mono 是什么

pi-mono 在当前基线由**两条并行技术栈**组成（本消化层概括为 **library-first**，不代表官方跨版本 API 稳定性承诺）：

1. **CLI / SDK / RPC 栈**：`packages/ai` → `packages/agent`（6 文件最小运行核）→ `packages/coding-agent`（`AgentSession` + JSONL [`SessionManager` 会话树](../packages/coding-agent/docs/sdk.md#session-storage) + `pi-tui` + `pi-mcp` + `pi-codemode`）。**`coding-agent` 不依赖 `chord` 与 `durable`**。
2. **多进程持久应用栈（仓内现役重心）**：`packages/schema` + `packages/telemetry` → `packages/chord`（v2 唯一运行时，386 src / 27 导出）→ `packages/durable`（持久会话与任务调度，5 存储后端）+ `packages/env`（TS 客户端 + Rust 2024 `pi-env` daemon，含 `pi-env http` 与 Windows ConPTY）→ **`apps/roam` + `apps/roam-mac` + `apps/roam-windows`**（`@earendil-works/pi-roam`，44 插件，Node `>=26.15.1`）；旧原型 `apps/p2` + `apps/p2-mac` 处于过渡期。

当前 monorepo 包含 **12** 个 `packages/*`（11 个公开发布 + 私有 `evals`，全部 lockstep `1.11.0`）以及 **5** 个 `apps/*`（其中 `apps/roam` 以 `@earendil-works/pi-roam@1.11.0` 锁步发布）：

| 包 / 目录 | 职责 | 层级 | 归属消化页 |
|---|---|---|---|
| `packages/ai` | 多 provider LLM / 图像 / 决策 API（43+ provider、19 wire API / `src/api/` 57 文件、232 src / 210 tests、`src/auth/` 20 文件 15 OAuth、`catalog/` 生成器、Opus/Sonnet 5.6、Gemini Helium、Clef 2、`catchRedirect`） | 基础设施 | [5.1_AI_API_Layer](agent/05-Infra/5.1_AI_API_Layer.md)、[5.2_AI_Auth_Subsystem](agent/05-Infra/5.2_AI_Auth_Subsystem.md) |
| `packages/schema` | 零依赖无 `eval` 闭包 JSON Schema 编译器（Draft 2020-12/7、TypeBox `Static` 兼容）；导出 `.`（预算 10 文件）与 `./formats`；被仓内 **6** 包依赖（不含 `codemode`） | 基础设施 | [architecture-next/schema.md](architecture-next/schema.md) |
| `packages/telemetry` | 零依赖 vendor-neutral 回调式 span / metric / link / propagation 契约 + `TelemetryStore` + `/render`；`ai`/`chord`/`durable` 共用 | 基础设施 | [5.3_Telemetry_Layer](agent/05-Infra/5.3_Telemetry_Layer.md) |
| `packages/tui` | 自定义差分渲染终端 UI（非 React Ink）：CSI 2026、`TuiMainScreen`/`TuiAltScreen`、增量 `Editor` 换行与限频、容器复用、`visibleWidth` 4,096 缓存、`ScrollView` resize 锚点、原生 N-API 剪贴板预编译 | UI 框架 | [5.4_TUI_and_Modern_CLI_Surfaces](agent/05-Infra/5.4_TUI_and_Modern_CLI_Surfaces.md)、[test-strategy/04](test-strategy/04-tui-headless-testing.md) |
| `packages/agent` | 最小纯循环核（6 源文件）：`Agent`、`agentLoop`、`missingToolError`、proxy stream、类型——不含 session/harness/内置工具；依赖 `pi-ai` + `pi-schema` | Agent 内核 | [agent/01-Anatomy](agent/01-Anatomy/README.md)、[agent/02-Runtime](agent/02-Runtime/README.md) |
| `packages/coding-agent` | 旗舰 CLI/TUI/RPC/SDK（272 src / 389 tests、41 事件扩展系统、8 内置工具、4 内置扩展 `codemode`/`mcp`/`tool-search`/`llama`、`models.json` classifier/image、`directCallError`、43 篇 `docs/`）；不依赖 `chord`/`durable` | CLI 应用外壳 | [agent/](agent/README.md)、[integration/](integration/README.md)、[extensions/](extensions/README.md)、[5.4_TUI_and_Modern_CLI_Surfaces](agent/05-Infra/5.4_TUI_and_Modern_CLI_Surfaces.md) |
| `packages/mcp` | 独立 MCP 客户端（stdio / pipe / Streamable HTTP + OAuth `fetch` 选项 + 无状态 `2026-07-28`；避免加载 `undici`）；不依赖官方 MCP SDK，依赖 `pi-schema`（仅 `./config-schema`） | 集成 | [orchestration/05-ecosystem-tools](orchestration/05-ecosystem-tools.md)、[harness/2.2](harness/02-Boundaries/2.2_no_interop_protocol.md) |
| `packages/codemode` | QuickJS-WASM 沙箱（Node/Bun worker + Cloudflare DO `/portable`/`/cloudflare`），提供 BM25 `api()` 发现与 `pendingNamespaces`；仅依赖 `quickjs-wasi`（零 pi 依赖） | 集成 | [orchestration/04-codemode](orchestration/04-codemode.md) |
| `packages/chord` | 跨进程对象与热重载插件运行时（v2 唯一，386 src / 342 tests / **27** 子路径导出含 `./files`）：store schema **v4**、link 协议 **v5**、schema 懒校验、`watch()` 等待初值、`CodeCache`/`HostExports`/`FacetCache`、`select`/`applyOnly`、磁盘比对 dirty | 新架构层 | [architecture-next/chord.md](architecture-next/chord.md) |
| `packages/durable` | 持久会话事实层与 Harness 运行时（**27** harness 文件、`spec.md` **7,743** 行、118 tests）：**5 后端**（SQLite schema **v3**/`StoreStorage`）、`abort()` 返回 `{ withdrawn }`、codemode parking、`subject()`、`onRunEnd()`、`recordUsage()`、`./images/fit` 预算 **103** | 新架构层 | [architecture-next/durable-and-storage.md](architecture-next/durable-and-storage.md)、[orchestration/07-durable-tasks](orchestration/07-durable-tasks.md)、[agent/3.5](agent/03-Memory/3.5_Session_v4.md) |
| `packages/env` | 跨机器/本机 `ExecutionEnv`（TS 客户端 + Rust 2024 `pi-env` daemon）：SSH + `pi-env agent` + **`pi-env http`**（`connectionFetch`）、Windows ConPTY & kept terminals、tagged `TerminalForeground`、`DaemonCommandsExecutionEnv`、安装防降级与吊销 | 新架构层 | [architecture-next/env-daemon.md](architecture-next/env-daemon.md) |
| `packages/evals` | 私有行为与文档增益评测 harness（`vitest-evals` + Docker `without_docs`/`with_docs` 对照） | 评测（私有） | [test-strategy/07-evals-separation](test-strategy/07-evals-separation.md) |
| `apps/roam` + `apps/roam-mac` + `apps/roam-windows` | **现役主力产品家族**（`@earendil-works/pi-roam@1.11.0`，4,734 + 275 + 185 文件，Node `>=26.15.1`）：极简基座 + Things/World/Ticks + **44** 插件 + `./v1*` 稳定插件 API + Elanor React 19 UI + SwiftUI/WinUI 3 原生壳 + **30** 篇 `docs/`（27 `mutations.ts`） | 产品应用层 | [architecture-next/apps-roam.md](architecture-next/apps-roam.md) |
| `apps/p2` + `apps/p2-mac` | 过渡原型（"will be gone soon"，1,153 + 38 文件，48 插件 + `--permission` 沙箱 TUI + 语音服务 + AppKit + WKWebView spike） | 旧原型应用层 | [architecture-next/apps-p2-legacy.md](architecture-next/apps-p2-legacy.md) |
| `.github/workflows/`（**21**）、`.pi/`（7/5/4）、`scripts/`、`nix/` | 贡献门禁、**14 步并行** `npm run check`（`scripts/check.mjs`，覆盖 `packages/*` + `apps/roam`）、`scripts/test-all.mjs`、`scripts/git-hooks.mjs`、5 包 12 入口预算、**18** 个 vitest 配置、CI 与 Nix 离线构建 | 仓库治理与工程层 | [harness/03-Discipline](harness/03-Discipline/README.md)、[test-strategy/](test-strategy/README.md)、[`_pi_extension_agent_ready_development/`](../_pi_extension_agent_ready_development/00-index.md) |

## 核心思想

这个目录的核心不是“多写几篇总结”，而是做三件事：

1. **把项目读薄。** 先把 pi-mono 压成少数关键心智模型：双技术栈（CLI/SDK vs Chord+Durable+Roam）、library-first 集成、两种 harness、Agent 内核与外壳分离、扩展系统、工具注册链、消息转换桥。
2. **把误解挡住。** 例如 `pi-coding-agent` 没有内置 HTTP server 集成路径——SDK（进程内）和 RPC（JSONL 子进程）才是；`pi-tui` 是自定义差分渲染库而非 React Ink；`coding-agent` 不依赖 `chord` 和 `durable`；`packages/agent` 是 6 文件纯循环核。
3. **把研究变成入口。** 每一轮研究都沉淀成可验证的读者路径与清晰事实归属，而不是堆砌零散补丁。

## 这个目录的特点

- **读者优先。** 先回答陌生读者的问题，再放源码符号与路径。
- **分层阅读。** 入口文档只讲判断和地图，深文档才讲 API、事件和源码细节。
- **事实和解释分开。** 能从源码、README、docs 核对的写成“硬事实”；帮助理解的抽象写成“解释”。
- **核心运行时和产品外壳分开。** CLI/TUI（`coding-agent`）与多进程 Web/原生桌面壳（`apps/roam` + `apps/roam-mac`/`apps/roam-windows`）分别建立在 `agent` 与 `chord + durable` 两套运行时之上。
- **只改语料目录。** 这是研究层，不污染 upstream 源码和正式文档。

## 两种 Harness 不要混淆

pi-mono 里需要严格区分两种 harness：

| 名称 | 关心的问题 | 阅读入口 |
|---|---|---|
| 内部能力 harness | 扩展、工具、模型、快捷键、CLI flag、Skill、Prompt 如何进入 Agent loop | [`agent/04-Harness/README.md`](agent/04-Harness/README.md)（接线层总览）；机制细节见 [`agent/01-Anatomy/1.4_Extension_System.md`](agent/01-Anatomy/1.4_Extension_System.md) |
| 外部集成 harness | 另一个产品如何启动 pi-mono、创建 session、发请求、听事件、处理状态 | [`integration/`](integration/) |

> **关于 "harness" 的四层含义**：① **内部能力 harness**（`agent/04-Harness/`）——扩展、Skill、工具进入 Agent loop 的接线层；② **外部集成 harness**（`integration/`）——外部宿主嵌入 pi-mono 的接入面；③ **Durable Harness**（`packages/durable`）——独立持久会话与任务编排运行时（`v1.0.0` 从 `pi-agent-core` 剥离后由 `packages/durable` 承接）；④ **`harness/` 目录**——对 pi 作为开源 coding harness 的架构评价维度。

## 推荐阅读路径

### 10 分钟：快速判断能不能嵌入、全仓重心在哪

1. 阅读本文件了解双技术栈与全仓 12 包 + 5 应用分布
2. 看 [`integration/README.md`](integration/README.md) 了解 Track 1（SDK/RPC）与 Track 2（Durable/Env/Chord v2）两条嵌入路径
3. 若关心现代多进程产品形态与主力工程重心，直接看 [`architecture-next/apps-roam.md`](architecture-next/apps-roam.md) 与 [`architecture-next/chord.md`](architecture-next/chord.md)

### 30 分钟：建立 Agent 骨架

1. [`agent/01-Anatomy/`](agent/01-Anatomy/README.md) — 静态结构：Agent 信息、消息图、工具注册、扩展系统
2. 源码深潜：`packages/agent/src/agent.ts`、`packages/agent/src/types.ts`、`packages/coding-agent/src/core/sdk.ts`、`packages/coding-agent/src/core/agent-session-runtime.ts`

### 深入专题：按问题进入

- Agent 内核、消息循环与基础设施（AI/Auth/Telemetry/TUI/现代 CLI）：[`agent/`](agent/README.md)
- 外部宿主嵌入（SDK / RPC / Durable / Chord v2）：[`integration/`](integration/README.md)
- “极简核 + 靠扩展长能力”的扩充四轴与套路：[`extensions/`](extensions/README.md)
- 新架构与主力产品（`apps/roam`、Chord v2、Durable 5 后端、`pi-schema`、`pi-env`、`apps/p2`）：[`architecture-next/`](architecture-next/README.md)
- 平台评价（架构、边界、开发纪律、自描述、设计因果）：[`harness/`](harness/README.md)
- 工作编排（双队列、codemode `api()`、MCP `2026-07-28`、Durable `ToolPark`/Signals/Gates）：[`orchestration/`](orchestration/README.md)
- 配置哲学、五层框架与 `settings.json` 真相：[`composition/`](composition/README.md)
- 官方测试体系（环境隔离、14 步并行 check、Faux、TUI 无头、持久恢复、评测分轨）：[`test-strategy/`](test-strategy/README.md)
- 会话轨迹不变量与录制回放：[`trajectory/`](trajectory/README.md)

## 子目录

| 目录 | 聚焦 | 一句话 |
|---|---|---|
| `agent/` | Agent 内核与基础设施 | 静态结构、运行时、内存管理、harness 机制、AI/Auth/Telemetry/TUI/现代 CLI 面（27 篇） |
| `integration/` | 外部集成 | SDK/RPC 与 Durable/Env/Chord v2 嵌入路径、事件模型、recipes |
| `harness/` | 平台评价 | 架构、边界、开发纪律、自描述与 [05-Design-Causality/](harness/05-Design-Causality/README.md) |
| `orchestration/` | 工作编排 | 驾驶座视角的原语阶梯：双队列、钩子、扩展、subagent、codemode、MCP、durable 任务 |
| `extensions/` | 扩充思路 | 极简核 + 靠扩展长能力：核边界、扩充四轴、工厂套路、包协议 |
| `composition/` | 配置哲学与用户决策 | 五层框架、扩展轴、真实 `settings.json`、`AGENTS.md` 设计、token 预算审计 |
| `architecture-next/` | 新架构层与 `apps/` | `apps/roam` 家族、Chord v2、Durable 5 后端、`pi-schema`、`pi-env`、`apps/p2` 旧原型与历史删除记录 |
| `test-strategy/` | 官方测试体系与工程纪律 | 环境隔离、五级金字塔、Faux 驱动、TUI 无头、持久恢复与评测分轨 |
| `trajectory/` | 会话轨迹 | transcript 即 model-visible 状态：不变量链、session JSONL、faux 表达力与回放夹具 |
| `_evidence/` | 证据台账与门禁工具 | `repo-facts.v1.11.0.json`、`claims.json`、`verify-evidence.mjs`、`check-prose.mjs`、`verify-all-corpora.mjs` |
| `_change_log/` | 上游同步记录 | 每次 upstream 版本同步的变更摘要、计划与影响评估 |

## 与同级目录的关系

| 目录 | 本质 | 受众 |
|---|---|---|
| **`_digested/`** | 源码消化，机制与架构剖析 | 想系统搞懂 pi-mono 内部结构与现代演进重心的人 |
| [`../_faq_on_digested/`](../_faq_on_digested/README.md) | 跨多份材料与源码的专题问答（活体指南 + 冻结快照分治） | 问题驱动查证者 |
| [`../_pi_extension_agent_ready_development/`](../_pi_extension_agent_ready_development/00-index.md) | 独立可发行的四卷工程语料（Agent 时代思想 / 扩展开发 / 仓内 Harness / SDLC 参考） | 扩展仓 owner、架构师与 coding agent |

## 校验门禁

修改后在仓库根目录运行：

```sh
node _digested/_evidence/tools/verify-evidence.mjs --corpus _digested --repo .
node _digested/_evidence/tools/check-prose.mjs --include-digested --repo .
node _digested/_evidence/tools/verify-all-corpora.mjs --corpus _digested --repo .
```

---

## 版本史

<!-- archive -->
- **R16（sync-0021，v1.10.0 → v1.11.0，2026-12-22，merge `d804666bf9`）**：`apps/p4*` 正式更名发布为 `apps/roam*`（`@earendil-works/pi-roam@1.11.0`，44 插件、30 docs md、27 `mutations.ts`、`engines.node >= 26.15.1`、`apps-p4.md` → `apps-roam.md`）；`npm run check` 重构为 **14 步并行 `scripts/check.mjs`**（纳入 `apps/roam`、`check-model-type-comparison.mjs` 替代 Grit 插件、`typescript 7.1.1-rc`）、`npm test` 改为 `scripts/test-all.mjs`、`scripts/git-hooks.mjs` 取代 `husky`、`.github/workflows/` 扩至 **21** 个（`pi-roam-*.yml` 替代 `p4-mac.yml`）；Chord store schema 升至 **v4**（link 协议仍 **v5**）、懒校验与 `watch()` 等待初值、`CodeCache`/`HostExports`/`FacetCache`/`./files`；Durable `abort()` 返回 `{ withdrawn }`、codemode parking、`subject()`/`onRunEnd()`/`recordUsage()`、`./images/fit` 预算 102 → **103**；`pi-env http` 与 Windows ConPTY/kept terminals；`pi-ai` Opus/Sonnet 5.6、Gemini Helium、Clef 2；`pi-tui` 增量 `Editor` 换行与限频零分配。详见 [`_change_log/0021-v1.10.0-to-v1.11.0.md`](_change_log/0021-v1.10.0-to-v1.11.0.md)。
- **R15（全仓三语料深度对齐，基线不变 `v1.10.0` / `23b38e60d`）**：建立机器真相源 `repo-facts.v1.10.0.json` 与跨三语料统一门禁 `verify-all-corpora.mjs`，加固 `verify-evidence.mjs`（防空绿 locator）与 `verify.mjs`（防拆表/空引用/过期 SVG）；全量重写 `_digested/`、`_faq_on_digested/`、`_pi_extension_agent_ready_development/` 存量漂移正文并重绘目检过时 SVG；补齐 `apps-p4.md`、`apps-p2-legacy.md`、`schema.md`、`env-daemon.md`、`5.4_TUI_and_Modern_CLI_Surfaces.md` 五篇新专章；全仓 `check-prose --include-digested` 清零至 0 违规。
- **sync-0018–0020（v1.8.0 → v1.10.0，2026-12-12）**：跨 `v1.9.0`/`v1.9.1`/`v1.10.0`（1,879 commits，merge `2c30940e1`）：`p3` 三件套删除、`p4-mac`/`p4-windows` 新增、`apps/p4/docs/` 重组（`How we work`、260 条决策 [头注 1–247]）、chord `chord.plugins` + link v5 + Brands + ESM lazy 页面 + `AppApi.files`、pending namespaces + `pi.tool` v5、CI 8-job `os × name` 矩阵 + `scripts/test-suite.sh` + `test.sh` 参数化、`pi-env` 迁至平台原生路径。详见 [`_change_log/0018`](_change_log/0018-v1.8.0-to-v1.9.0.md)、[`0019`](_change_log/0019-v1.9.0-to-v1.9.1.md)、[`0020`](_change_log/0020-v1.9.1-to-v1.10.0.md) 与 [`_plan-1-v1.10.0.md`](_change_log/_plan-1-v1.10.0.md)。
- **sync-0016–0017（v1.6.1 → v1.8.0，2026-12-06）**：chord ticks + link v4 + `defineDocument` + cached tables/ordered members；durable `FileSystem.flushDir` + SQLite schema v3 + `pi-images`；`apps/p4` 出现；MCP `2026-07-28`；`pi.appendUsage()`。详见 [`0016`](_change_log/0016-v1.6.1-to-v1.7.0.md)、[`0017`](_change_log/0017-v1.7.0-to-v1.8.0.md)。
- **sync-0012–0015（v1.5.0 → v1.6.1，2026-11-26）**：chord v2 转正、v1 删除；`apps/` 层出现；durable `ToolPark`/Signals/Gates；1.6.1 tagged-union 扫荡；MCP 能力下沉 `packages/mcp`。详见 [`0012`](_change_log/0012-v1.5.0-to-v1.5.1.md)–[`0015`](_change_log/0015-v1.6.0-to-v1.6.1.md)。
- **sync-0011（v1.4.0 → v1.5.0，2026-11-02）**：新增 `packages/schema`（11→12 包）；chord 双运行时过渡；durable 34 条 Breaking（group commit、`ConversationView`、`persistWithinMs`）；模型目录迁入 `packages/ai/catalog/`。详见 [`0011`](_change_log/0011-v1.4.0-to-v1.5.0.md)。
- **sync-0010（v1.2.0 → v1.4.0，2026-10-26）**：durable `sleeping` 状态、IndexedDB、SQLite schema v2、crash-loop guard、telemetry 横切层。详见 [`0010`](_change_log/0010-v1.2.0-to-v1.4.0.md)。
- **sync-0009（v1.0.3 → v1.2.0，2026-10-14）**：`packages/{protocol,client,server}` 三包删除（不在这 12 个之内，13+1−3=11，至 v1.5.0 增 `schema` 为 12）；chord2 重写；`packages/env` 转入 release。详见 [`0009`](_change_log/0009-v1.0.3-to-v1.2.0.md)。
- **更早基线（v0.75.3 → v1.0.3）**：见 [`0001`](_change_log/0001-baseline-v0.75.3.md)–[`0008`](_change_log/0008-v1.0.0-to-v1.0.3.md)。
<!-- /archive -->

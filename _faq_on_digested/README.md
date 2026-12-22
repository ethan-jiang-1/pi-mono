# FAQ on Digested · 基于消化材料的二次研究

这个目录不是面向学习者的 FAQ。这里的每一个问题是我们在阅读消化材料、翻源码的过程中**自己产生的困惑**，答案需要跨越多个 `_digested/` 条目、甚至结合源码才能综合出来。

简单说：**一子目录 = 一个探究过的问题，答案是自己综合出来的，不是从某一份材料里直接抄的。**

> **阅读导航**：活体专题（如 `01`–`05`）已按「共鸣开场 → 架构主图 SVG → 核心判断 → 深水区全量参考」重排，首屏 15 秒即可抓取骨架，按需再潜入源码锚点与完整表格。标为 `[快照]` / `[归档快照]` 的专题（如 `06`、`09`、`13`）冻结了历史时点对照或调研语料，主图与结论均附时点注记，不代表外部生态当前实时状态。

> **当前研究基线**：涉及运行时行为与工程机制的结论统一以 pi-mono **`v1.11.0`（upstream tag `968e93846`）** 为准，台账见 [`_evidence/corpus.json`](_evidence/corpus.json) 与 [`_evidence/render.md`](_evidence/render.md)（223 条证据全量核验通过）。
>
> 全目录所有活体专题（含第 12 篇理念专题）均已对齐 `v1.11.0` 统一基线；历史时点快照与已升级归档在下表显式标注，各轮演进摘要收拢于文末 [版本史](#版本史)。

## 和 `_digested/` 的区别

| | `_digested/` | `_faq_on_digested/` |
|---|---|---|
| 读者 | 第一次研究 pi-mono 的人 | 我自己（产出者） |
| 答案来源 | 源码消化 + 整理 | 跨多份消化材料 + 源码的综合推断 |
| 本质 | 文档 | 研究过程的归档 |
| 粒度 | 按主题分 section | 一个问题一个子目录 |

## 目录结构

```text
_faq_on_digested/
├── README.md
├── _evidence/             # 证据台账（corpus.json / claims.json / render.md）
├── <NN_question-slug>/
│   ├── question.md        # 问题描述 + 背景
│   ├── answer.md          # 答案 / 分析 / 结论
│   └── research.md        # 可选：一手证据账本与复核边界
```

## 命名约定

- `NN_` 数字前缀按创建时间排序
- slug 用英文，简短描述问题主题

## 已有问题

状态标签说明：**[活体]** 持续对齐 `v1.11.0` 基线；**[活体+快照分篇]** 主结论对齐 `v1.11.0`，部分外部语料/对照表保留冻结快照；**[快照]** 特定时点的外部生态调研快照；**[归档快照]** 全篇保留历史时点冻结快照（或已升级进入 `_digested/`），本目录保留原始探究过程。

- **[活体]** [`01_model_switching/`](01_model_switching/question.md) — pi-mono TUI 里怎么换模型？Ctrl+P 背后发生了什么？
- **[活体]** [`02_tui_keybindings/`](02_tui_keybindings/question.md) — pi-mono TUI 有哪些快捷键？分别干什么？
- **[活体]** [`03_third_party_provider_baseurl/`](03_third_party_provider_baseurl/question.md) — 第三方中转模型怎么挂才不和官方 DeepSeek 冲突？（模型身份、同名 upsert、deepseek.com 魔法探测失效）
- **[活体]** [`04_root_entry_doc_design/`](04_root_entry_doc_design/question.md) — Pi 根入口文档的**静态设计**：这张地图怎么画？（Pi 静态层几乎没画地图，把它委托给运行时）
- **[活体]** [`05_root_entry_doc_navigation/`](05_root_entry_doc_navigation/question.md) — Pi 跑起来之后根入口文档怎么被**动态消费**？（注入 buildSystemPrompt + read 拉取 + compaction 回收）
- **[归档快照]** [`06_pi_vs_dsh/`](06_pi_vs_dsh/question.md) — pi vs DSH：两个“很灵活”的 harness，共性、差异、优缺点？——可扩展性 vs 可组合性（7 篇研究分篇均标为 `<!-- snapshot -->` 历史时点快照，`answer.md` 附 `v1.11.0` 演进说明框）
- **[活体+快照分篇]** [`07_pi_usage_scenarios/`](07_pi_usage_scenarios/question.md) — Pi“只是命令行”是不是能力有限？正常/合理用法有哪些？（三路深挖修订版：CC/Codex 映射、本机审计、包生态、社区实战、2026 跨 harness 新实践、三层组装 starter kit；`04`–`07` 保留 2026-09-02 实地/生态快照）
- **[活体]** [`08_extension_vs_package/`](08_extension_vs_package/question.md) — Extension 和 Package 到底是什么区别？（两篇并列文档、两套安装路径、settings 里并列的两个键）
- **[快照]** [`09_package_ecosystem/`](09_package_ecosystem/question.md) — pi 包生态全景：规模、集中度、品类、空位（2026-09-11 的 5412 包快照 + 选装菜单）
- **[活体]** [`10_getting_started_first_extension/`](10_getting_started_first_extension/question.md) — 如何在 Pi 底下开发第一个插件/扩展？按诉求性质怎么选型与落地最合理？（性质推荐矩阵、三秒调试循环、五类模板、多轴门禁实战与工程避坑）
- **[活体+快照分篇]** [`11_production_extension_repo_archetypes/`](11_production_extension_repo_archetypes/question.md) — 真实世界头部 Pi 扩展的工程架构与 Repo 组织解剖（外部标杆逐案深度拆解：前后诉求、影响面、利用能力与代码逻辑结构；含外部版本快照）
- **[活体]** [`12_pi_philosophy/`](12_pi_philosophy/question.md) — Pi 自己的理念是什么？（作者原生动机、核心纪律、上下文/会话/宿主选择、人的理解责任、自动恢复边界与 SDLC/结构质量闭环）
- **[归档快照]** [`13_recorded_session_snapshots/`](13_recorded_session_snapshots/question.md) — Pi 里有没有 DSH「录制会话快照」的思想？（不变量同根实现两极：transcript 即请求源 vs request/header 录制；faux 全 authored 但四类失败覆盖三类半；轨迹资产的 DIY 夹具路径。**已升级**为 [`_digested/trajectory/`](../_digested/trajectory/README.md)，本目录保留研究过程归档）
- **[活体]** [`14_self_extension_vs_dsh_creator/`](14_self_extension_vs_dsh_creator/question.md) — Pi 里有没有类似 DSH「Creator 模式」的自扩展底座与实践？（Pi CLI 默认即零仪式自扩展底座 vs `apps/roam` Developing Pi Roam in Pi Roam 类 Creator 闭环 vs DSH 四层知识栈与强审批对照、社区源锚定实践与 DIY 三件套）

## 引用规范

引用 `_digested/` 中的材料时使用相对路径：

```markdown
_digested/agent/01-Anatomy/1.1_Agent_Info.md
_digested/integration/03-runtime-api.md
```

引用源码时标注 commit hash 或 tag，或通过 `_evidence/claims.json` 的 `[E###]` 锚定，避免链接与行号随时间失效。

## 版本史

旧版本摘要仅用于解释变更轨迹，不替代当前 `v1.11.0` 源码验证：

- **sync-0021（v1.10.0→v1.11.0，upstream tag `968e93846`）**：`apps/p4` 三件套正式更名并发布为 `apps/roam`（`@earendil-works/pi-roam@1.11.0`，`engines.node >= 26.15.1`，4,734 文件）/`apps/roam-mac`/`apps/roam-windows`；`npm run check` 改为 14 步并行 `scripts/check.mjs`（10 步根检查 + 4 步 roam 检查，含 `scripts/check-model-type-comparison.mjs` 替代 Grit 插件、`typescript 7.1.1-rc`、`scripts/check-runtime-deps.mjs` 切到稳定 TypeScript 7.1 API）；`husky` 移除改由 `scripts/git-hooks.mjs` 管理，`.husky/pre-commit` 精简为 3 步；`npm test` 委派 `scripts/test-all.mjs`；`.github/workflows/` 扩至 21 个（删 `p4-mac.yml`，新增 6 个 `pi-roam-*.yml`，`ci.yml` 新增 `pi-roam-checks` 与 `pi-roam-register-floor`）；`./images/fit` 预算 102→103；Chord 扩至 27 个代码子路径导出（新增 `./files`）、store schema v4、schema 懒校验、`watch()` 首跑等待、`CodeCache`/`HostExports`；Durable `abort()` 返回 `{ withdrawn }`、codemode parking、`subject()`/`onRunEnd()`；`pi-env http`、Windows ConPTY 与 tagged `TerminalForeground`；`google-ai-ultra` 默认模型改为 `gemini-helium`；`things-decisions.md` 达 273 条。详见 [`0021`](../_digested/_change_log/0021-v1.10.0-to-v1.11.0.md)。

- **sync-0018–0020（v1.8.0→v1.10.0，2026-12-12 merge `2c30940e1`）**：一跳跨 v1.9.0 / v1.9.1 / v1.10.0 三个 tag（零冲突）：apps 换代（p3 三件套删除、新增 p4-mac / p4-windows）；p4 文档重组（`process.md` 重写为 How we work，`chord-practices.md` / `kind-pattern.md` / `tutorial` 删除，新增 `developing.md` 等 10 项）；chord 插件布局（`chord.plugins`）、link 协议 v5、类型品牌、`clearStaleLock` 删除、页面 base bundle 改 ES module、host package 另一路径被拒；pending namespaces（coding-agent / codemode / durable，`pi.tool` v5，`codemode.reachesTools` Breaking）；CI `test` 矩阵升级为 `os × name` 8 job + `scripts/test-suite.sh` + `test.sh` 参数化；`preview-packages` cleanup 改 `delete` 事件；`./images/fit` 预算 100→102（新增 `namespaces.ts` 与 `names.ts` 共 2 文件）；env 目录迁到平台路径；ai 新增 `rank`/`label`、Google AI Ultra、GPT-6.3 Astra、`claudeCodeToolNames`；`things-decisions.md` 文首标注 `1–247`、正文实际编号条目已达 260 条。详见 [`0018`](../_digested/_change_log/0018-v1.8.0-to-v1.9.0.md)、[`0019`](../_digested/_change_log/0019-v1.9.0-to-v1.9.1.md)、[`0020`](../_digested/_change_log/0020-v1.9.1-to-v1.10.0.md) 与计划 [`_plan-1-v1.10.0.md`](../_digested/_change_log/_plan-1-v1.10.0.md)。
- **sync-0016–0017（v1.6.1→v1.8.0，2026-12-06 merge `c2da52d0b`）**：chord 授权单位从 `grantable`/`flags` 换成 ticks（link 协议 4）、`defineState`→`defineDocument`、新增 cached tables / ordered members / facade；durable `FileSystem.flushDir` 必需、索引字符串纯文本（SQLite schema 3）、`pi-images` 第二图像处理器；`apps/p4` 出现（target API），p3 冻结、指南迁到 `apps/p4/docs/`，新增 p3-mac / p3-windows；coding-agent 三条 Breaking（`commandTransport`、`SessionManager.open` 目录语义、`openrouter-images` 换义）；MCP `2026-07-28` stateless revision；默认模型再平移（Cloudflare 系 → GLM 5.3、`opencode` → Kimi K3.1 Pro）。详见 [`0016`](../_digested/_change_log/0016-v1.6.1-to-v1.7.0.md) 与 [`0017`](../_digested/_change_log/0017-v1.7.0-to-v1.8.0.md)。
- **sync-0012–0015（v1.5.1→v1.6.1，2026-11-26 merge `a1e6c97e6`）**：chord v2 转正为唯一运行时（v1 删除，facet 轴描述收敛见 [`../_digested/architecture-next/chord.md`](../_digested/architecture-next/chord.md)）；新增 `apps/` 层（p2 Web UI 原型 / p3 Pi Roam 方向 / p2-mac spike，见 [`../_digested/architecture-next/apps-p2-p3.md`](../_digested/architecture-next/apps-p2-p3.md)）；durable 可挂起工具（ToolPark / Signals / Gates，`pi.tool` v4）；1.6.1 tagged-union 扫荡（12 条 Breaking）；默认模型两轮大换（Anthropic → Opus 5.5，OpenAI 系 → GPT-6.2 Sol）；MCP 能力下沉 `packages/mcp`、`pi-decision` 决策协议；AGENTS.md 四轮新增规则。详见 [`0012`](../_digested/_change_log/0012-v1.5.0-to-v1.5.1.md) 等四篇。
- **sync-0011（v1.4.0→v1.5.0）**：`pi-schema` 接管核心包参数校验，发布版 `@earendil-works/pi-ai` 不再重导出 `Type`（仅 coding-agent 扩展运行时的虚拟模块 shim `pi-ai-extension-view.ts` 为旧扩展保留 `import { Type } from "@earendil-works/pi-ai"` 兼容视图，新代码应直接使用 `import { Type } from "typebox"`——见 [`../_digested/agent/01-Anatomy/1.3_Tool_Registry.md`](../_digested/agent/01-Anatomy/1.3_Tool_Registry.md)）；chord 成双运行时（`chord/next` experimental 首次有 export）；durable 34 条 Breaking 归四组（`Storage.commit(batches, receive, ctx)`、`watchEvents()` 整套删除改 `ConversationView` 窗口化、watch 换形、`progress.persistWithinMs` 默认 1 s 延迟落盘）；模型目录生成源搬到 `packages/ai/catalog/`。详见 [`0011`](../_digested/_change_log/0011-v1.4.0-to-v1.5.0.md)。
- **sync-0010（v1.2.0→v1.4.0）**：chord 在 v1.3.0 完成第二次收口（`Ref` / placement / async get / 协议 4），v1.4.0 加 `Context.telemetry` 与 `chord/sqlite`；durable 加 `sleeping` 状态（`TaskRuntime.sleep()` 删除）与 SQLite schema v2（不可回退）、crash-loop guard、IndexedDB、telemetry；telemetry 升为 ai/chord/durable 共用横切层；模型目录改为服务已发布客户端、发布前做兼容检查；client identity 统一 UA/attribution；01/02/03 残余缺口补齐并订正 01 篇此前一条误判。详见 [`0010`](../_digested/_change_log/0010-v1.2.0-to-v1.4.0.md)。
- **sync-0009（v1.0.3→v1.2.0，tag `06a466935`）**：`packages/{client,protocol,server}` 三包与 `coding-agent/src/experimental/` 服务栈整体删除、`chord2` 重写、`packages/env` 由 Unreleased 转入 release、tools 修饰符 `+name`/`-name`、`chord/PLANNING.md` 删除；受影响的 01/02/03/06/07/08/12 已逐条核对更新。详见 [`0009`](../_digested/_change_log/0009-v1.0.3-to-v1.2.0.md)。
- **sync-0008（v1.0.0→v1.0.3，tag `d78dc83d6`）与 sync-0007**：清偿 v0.85.x–1.0.0 研究债务（06/09 等篇含 v1.0.0 更正），并按 azure 改名、Home/End 键位、`--tools` MCP 语义、pi-env 成包更新 01/02/03 并给 07/08 补注。详见 [`0008`](../_digested/_change_log/0008-v1.0.0-to-v1.0.3.md)。

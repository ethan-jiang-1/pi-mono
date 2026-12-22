# harness/ — pi 作为 harness 平台的评价层

> **当前对齐基线**：pi-mono **`v1.11.0`**（tag `968e93846`）。评价对象涵盖 12 个 workspace 包 + 5 个应用（`apps/{p2,roam,p2-mac,roam-mac,roam-windows}`）、**41 个 `ExtensionAPI.on()` 事件重载**、**8 个内置工具**（默认激活 4 个）+ **4 个内置扩展**、**14 步并行 `npm run check`**（`scripts/check.mjs`）、**15 节 170 行 `AGENTS.md`**、8-job `ci.yml` 测试矩阵（另含 `pi-roam-checks` / `pi-roam-register-floor`）、MCP 客户端（含 `2026-07-28` 无状态修订版）与独立持久运行时 `@earendil-works/pi-durable`（`apps/roam`、`apps/p2`、`packages/env` 真实消费，`coding-agent` 零依赖）。历轮变更见页尾 [`## 版本史`](#版本史)。

## 这是什么

`agent/` 回答"扩展系统怎么运转、system prompt 怎么拼、agent loop 怎么跑"；`integration/` 回答"别的宿主怎么把 pi 接进去"。

本目录回答的是**第三个、也是历史侧重点漏掉的问题**：**pi 作为一个开源 coding harness，结构优不优秀、好不好扩充、对上面跑的 coding agent 自描述够不够。**

它不替代 `agent/` 的机制细节，而是在机制之上做评价：哪些接缝设计得好、为什么好，哪些边界是短板、对"开源吸纳新东西"意味着什么。

## 结构（五个子目录，每篇一个子议题）

每个大主题一个子目录，每个子议题一篇 MD，统一用 `codebase-design` 词汇 + 真 seam 检验 / deletion test / design-it-twice 写深。硬事实 / 解释 / 推测分开标。

| 问题 | 阅读入口 | 篇章 |
|---|---|---|
| 结构优秀不优秀、第三方好不好加能力 | [01-Architecture/](./01-Architecture/README.md) | 1.1 三层接缝 · 1.2 统一注入点 · 1.3 分发闭环 · 1.4 生命周期护栏 |
| 扩展的边界在哪、哪些能力加不了或没护栏 | [02-Boundaries/](./02-Boundaries/README.md) | 2.1 无内置沙箱 · 2.2 MCP 消费已接入、ACP 仍缺席 · 2.3 内层运行时迁至 durable · 2.4 无版本契约 |
| 它开发有没有策略和纪律 | [03-Discipline/](./03-Discipline/README.md) | 3.1 core-minimal · 3.2 一条规则 · 3.3 贡献门 · 3.4 工程规则 |
| 它有没有把自己说清楚给上面的 coding agent 听 | [04-Self-Description/](./04-Self-Description/README.md) | 4.1 system prompt 自述 · 4.2 工具 prompt 契约 · 4.3 文档随包 · 4.4 上下文分层 |
| 它为什么长成这个形状(因果、外置、摩擦差、反馈环) | [05-Design-Causality/](./05-Design-Causality/README.md) | 5.1 知识外置分层 · 5.2 形状因果 · 5.3 铺装路摩擦差 · 5.4 反馈三环 |

## 阅读路径

1. 先读 [01-Architecture/](./01-Architecture/README.md)：建立"三层接缝（真 seam 检验）+ 统一注入点（design-it-twice）+ 分发闭环 + 生命周期护栏"这个骨架
2. 再读 [02-Boundaries/](./02-Boundaries/README.md)：看清骨架的四条边界，避免高估
3. 然后读 [03-Discipline/](./03-Discipline/README.md) 和 [04-Self-Description/](./04-Self-Description/README.md)：从"怎么开发"和"怎么自述"两个角度补齐 harness 的评价
4. 最后读 [05-Design-Causality/](./05-Design-Causality/README.md)：回问一层因果——这些结构被什么逼出来、知识外置到哪层、摩擦差在哪、失败如何回写（事实全部取自 pi 源码）

## 写作定调（评价视角，区别于 agent/）

本目录是**评价文档**，不是机制文档。默认顺序：

1. `现象是什么` —— 读者 1 段内看懂"这篇在评价什么结构/行为"
2. `核心矛盾是什么` —— 至少两条互相拉扯的目标
3. `设计判断是什么` —— 评价核心：结构优不优秀、为什么；**硬事实 / 解释 / 推测分开标记**
4. `影响是什么` —— 对"开源吸纳新东西"或"作为 coding harness"意味着什么
5. `源码锚点是什么` —— 至少 2 个有效文件/函数锚点
6. `最小例证是什么` —— 一个可验证的观察信号，能证明或反驳判断

执行要求：

- 规则只在本 README 定义，不在每篇正文重复"写作规范"段落。
- **不与 `agent/` 重写机制**：引用对应篇章，只补评价。机制细节以 `agent/` 对应文档为准。
- **硬事实（能从源码核对）与评价（判断）分开**：评价要落到具体锚点，不能空谈"优秀"。
- **锚点给"为什么"**：不只列文件，要说清这个文件里的哪处设计支撑了判断。

## 与 agent/、integration/ 的边界

| 目录 | 本质 | 本目录的关系 |
|---|---|---|
| `agent/` | 机制解剖（怎么运转） | 本目录引用它，不重复 |
| `integration/` | 外部嵌入（怎么接进去） | 本目录 01 的分发闭环与其互补 |
| `extensions/` | 扩充思路（核有多小、扩充四轴、扩充套路） | 本目录评"结构/纪律"，它讲"思路"，互为表里 |
| `harness/`（本目录） | 平台评价（结构优不优秀、好不好扩展、自描述够不够） | 独立维度 |

当一篇评价需要大量复述机制时，说明它写偏了——应该引用 `agent/` 并只保留"这处设计为什么好/不好"。

---

## 版本史

- **v1.9.0–v1.10.0（sync-0018–0020）**：`apps/p3` 与 `AGENTS.md` 的 `Working on p3` 删除，`AGENTS.md` 收束为 15 节 162 行（新增 `npm --prefix packages/env run build:daemon`、重写 `Working on p4` 阅读路径）；`ci.yml` 测试矩阵扩为 `os × name` 8 档并新增 `scripts/test-suite.sh`；`scripts/check-entry-graphs.mjs` 覆盖 5 包 12 个声明入口（含 `./utils/validation: 42` 覆盖与 `./images/fit: 102`）；MCP 补充 `isMcpInputSchemaDeclarable`、Windows 进程树关停、`pendingNamespaces` 与 `THIRD_PARTY_NOTICES/`；`packages/durable` 已由 `apps/p4`、`apps/p2` 与 `packages/env` 真实消费（`src/harness/` 26 文件、`docs/spec.md` 7,397 行、5 存储后端含 `./storage/store`）；`05-Design-Causality/` 7 处锚点对齐现役文档标题，保留全部 `[E001]`–`[E012]` 证据引用。
- **v1.11.0（sync-0021）**：`apps/p4*` 更名发布为 `apps/roam*`（`@earendil-works/pi-roam@1.11.0`）；`AGENTS.md` 扩至 15 节 170 行（`Working on Pi Roam`）；`npm run check` 改为 **14 步并行 `scripts/check.mjs`**（纳入 `apps/roam`、`check-model-type-comparison.mjs` 替代 Grit 插件、`typescript 7.1.1-rc`），`durable` `./images/fit` 预算 102 → **103**；`scripts/git-hooks.mjs` 取代 `husky`；`agent-loop` 新增 `missingToolError`、`ToolDefinition.directCallError`；详见 [`_change_log/0021`](../_change_log/0021-v1.10.0-to-v1.11.0.md)。
- **v1.5.1–v1.6.1（sync-0012–0015）**：`AGENTS.md` 补三条 Code Quality 规则（禁冗余运行时检查 / 修法先看 sibling / tagged union 禁 `in`）与 `Reviews` 节；`Chord v2 Code Style` 覆盖全包；`check` 链定型 9 步，增链外 `check:released-changelogs`。
- **v1.0.0–v1.5.0（sync-0007–0011）**：v1.0.0 采纳 MCP 客户端（[2.2](02-Boundaries/2.2_no_interop_protocol.md) 重写）并将内层 harness 整体迁出 `pi-agent-core` 至 `packages/durable`（[2.3](02-Boundaries/2.3_agent_lane_contract_first.md) 改写）；`ExtensionAPI.on()` 增至 41 个重载；v1.2.0 删除 `coding-agent/src/experimental/` 服务栈与 `packages/{client,protocol,server}`；v1.5.0 校验底座切至 `@earendil-works/pi-schema`。
- **v0.84.3–v0.86.1**：内置工具 7→8（增 `powershell`）；新增 `user_bash` fail-closed、`cache_warming_decision`、transcript-first `SystemMessage` sections；`05-Design-Causality/` 局部复核并建立 `[E001]`–`[E012]` 证据锚点。

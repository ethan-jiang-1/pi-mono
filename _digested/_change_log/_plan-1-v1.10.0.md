# 同步计划 0018–0020：v1.8.0 → v1.10.0（两跳，已执行）

**日期**: 2026-12-12
**起始基线**: `v1.8.0` = `867444aa6`（2026-12-03）
**目标 tag**: `v1.10.0` = `23b38e60d`（2026-12-11）
**跨度**: `v1.8.0` → `v1.9.0`（12-09）→ `v1.9.1`（12-10）→ `v1.10.0`（12-11）。两个 minor 步进 + 一个 patch；每个 tag 一条 Discovery（0018 / 0019 / 0020），台账只在最后钉一次。
**口径**: 钉 release tag `v1.10.0`，**不追 main tip**。
**状态**: 已执行（结果见 §7）。

---

## 0. 一句话结论

这一轮不是「换链接」，而是**卷一的证据基座被上游整体换掉**：`apps/p4/docs/` 在 v1.9.0 被重组（`process.md` 重写为 `How we work`、`chord-practices.md` 与 `kind-pattern.md` 与 `tutorial` 删除、新增 `developing.md`/`base.md` 等 10 项），同时 `apps/p3`、`apps/p3-mac`、`apps/p3-windows` 删除、`apps/p4-mac` 与 `apps/p4-windows` 出现，CI 的 test 矩阵从 4 档变成 `os × name` 8 档。三套语料里 `_digested` 台账零失效，但**正文必须按上游重写**；extension 语料有 53 条台账源失效，49 条在卷一。

## 1. 已测量的现状（只读勘察，2026-12-12）

### 1.1 台账盲跑（`verify-evidence.mjs --tag`，不改任何文件）

| 语料 | 条目 / 源 | v1.9.0 | v1.9.1 | v1.10.0 |
|---|---|---|---|---|
| `_digested` | 34 / 34 | 0 stale | 0 stale | 0 stale |
| `_faq_on_digested` | 213 / 214 | 4 stale | 7 stale | 7 stale |
| `_pi_extension_agent_ready_development` | 145 / 430 | 51 stale | 51 stale | 53 stale |

extension 语料的 stale 源按路径（v1.10.0）：`apps/p4/docs/process.md` 40、`apps/p4/docs/testing.md` 4、`test.sh` 2、`packages/coding-agent/docs/extensions.md` 2、`apps/p4/docs/things-decisions.md` 2、`apps/p4/docs/names.md` 2、`apps/p4/docs/chord-practices.md` 1；按卷：卷一 49、卷四 2、卷二 2。**新增的 runtime 技术判断页（E141–E146）在 v1.10.0 全部通过。**

`_faq_on_digested` 的 7 条 stale（v1.10.0）：E043（`AGENTS.md` Commands 引文）、E110 与 E114（`.pi/skills/release.md`）、E179（`packages/durable/README.md`）、E195（`test/suite/harness.ts`）、E213（`docs/settings.md` 的 `codemode.inlineBudget` 3000 → 0）。

### 1.2 上游跨度

| 区间 | commits | 文件 | 行 |
|---|---|---|---|
| `v1.8.0..v1.9.0` | 1539 | 3384 | +390,605 / −227,048 |
| `v1.9.0..v1.9.1` | 131 | 923 | +57,076 / −7,170 |
| `v1.9.1..v1.10.0` | 209 | 1966 | +70,400 / −30,105 |

### 1.3 结构事件

1. **apps 换代**：`p3`、`p3-mac`、`p3-windows` 删除；`p4-mac`、`p4-windows` 新增；`apps/p4` 保留。`packages/` 仍是 12 个包。
2. **p4 文档重组**：`process.md`（`Doing a package` → `How we work`）、`chord-practices.md` 与 `kind-pattern.md` 与 `tutorial` 删除；新增 `apps.md`、`base.md`、`data.md`、`developing.md`、`harness.md`、`page.md`、`plugins.md`、`recipes/`、`sessions.md`、`things.md`。
3. **根规则**：`AGENTS.md` 新增「源码 checkout 没有 pi-env daemon，先 `npm --prefix packages/env run build:daemon`」；「Working on p3」整节删除；p4 一节改为「按它给出的 reading path 读」。`CONTRIBUTING.md` 未变。
4. **CI**：`ci.yml` 的 `test` 改为 `os: [ubuntu-latest, macos-latest] × name: [coding-agent, durable, chord, other]`（8 job），Linux 走 `scripts/test-suite.sh <suite>`，macOS 走 `./test.sh scripts/test-suite.sh <suite>`；`test.sh` 现在接受参数替换被隔离执行的命令；`preview-packages.yml` 的 cleanup 从 `pull_request_target: closed` 改为 `delete` 事件；`p2-cloud-bundle.yml` 删除、`p4-mac.yml` 新增（731 行）；`env-daemons.yml` 修改。
5. **成本合同**：`scripts/check-entry-graphs.mjs` 的 `packages/durable` → `./images/fit` 预算 100 → 102（注释说明 pending namespace 的名字匹配）。
6. **发布**：`.pi/skills/release.md` 第 4 步新增「pi-env 发布后把 p4-mac 的 daemon pin 移过去」。
7. **包级 Breaking/特性**：coding-agent 1.10.0 `codemode.reachesTools` 语义 + `pi.registerPendingNamespace()`/`getPendingNamespaces()`、`pi.getAllTools()` 报 `outputSchema`、system prompt 新增 `model` 段、symlink/大小写去重；chord 1.9.0 插件布局（`chord.plugins`）、link 协议 v5、类型品牌、`clearStaleLock` 删除、`processLock` 在 AIX/SunOS 抛错，1.9.1 页面 base bundle 改 ES module 与 lazy page modules，1.10.0 拒绝 host package 的另一路径；env 1.9.0 `Transport.close`、1.10.0 pi-env 目录迁到平台路径；ai 1.9.0 `rank`/`label` 与 google-ai-ultra，1.10.0 GPT-6.3 Astra 与 `claudeCodeToolNames`；durable `pi.tool` v5 与 pending namespaces；mcp `isMcpInputSchemaDeclarable` 与 Windows 进程树；tui 1.9.1/1.10.0 渲染性能。
8. **未变**：`.pi/skills`（5）、`.pi/prompts`（7）、`.pi/extensions`（4）、根 `check` 链（9 步）、`CONTRIBUTING.md`、`packages/` 清单。

### 1.4 机械工作量

| 项 | 数量 |
|---|---|
| 需改写的台账源 | extension 53 / faq 7 / digested 0 |
| 需改 tag 的外链 | extension 435（7 个文件，其中 `render.md` 427）/ faq 214 / digested 34 |
| `verify.mjs` 的 `BASELINE_TAG` 与外链正则 | 1 处常量 + 负例断言 |
| 三份 `corpus.json` | 3 |

## 2. Owner 决策

| # | 决策 | 理由 |
|---|---|---|
| D1 | **合入上游 tag**：把 `v1.10.0` 以 `--no-ff` 合进 `ethan` | 本仓库每一轮同步都先合入（0016–0019）；读者核对正文时打开的是工作树，而 `_digested` 有 1432 处、`_faq_on_digested` 有 374 处行内源码路径引用。不合入，正文与工作树错位。工作树当前干净，本地改动只在 `_digested/_change_log/` 与 `_pi_extension_agent_ready_development/`，上游不碰这些路径，预期零冲突。 |
| D2 | **先合入再改语料** | 合入后工作树就是 v1.10.0，改写正文时可以直接读源码；台账核验本来就走 `git show <tag>:`，两者不冲突。 |
| D3 | **一次基线，不做中间基线** | 中间钉 v1.9.0 只会制造两轮同样的改动；上一轮也是一跳跨两 release（0016–0017）。三条 Discovery 记录按 tag 分开，基线只钉 `v1.10.0`。 |
| D4 | **卷一先判断、后改写** | 新版 p4 流程写的是「small changes, straight to main, seen running before they land」，与卷一「计划先行」「agent 不做决定」不完全同形。逐条判断：能在新文档找到同义表述的改挂新文档；找不到的在该页与限度页写明「基线时成立，新流程下需重新评估」，不静默删除。 |
| D5 | **计数基线不变** | 5 skill / 7 prompt / 4 extension / 9 步 check 在 v1.10.0 均未变，`verify.mjs` 的计数规则不用改。 |
| D6 | **本轮完成判据是「基线 + 台账 + 事实页」** | 判据：三语料台账对 v1.10.0 全部 0 stale；所有断言了已变事实的页都改对；上游新增能力记进拥有该主题的页；没做完的逐项写进 carry-over，不含糊。 |

## 3. 阶段与验收

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0 | 确认工作树干净；`git merge --no-ff v1.10.0`；`npm install --ignore-scripts`；刷新模型数据；`npm run build`；`npm run check` | merge 无冲突或冲突全部在本地语料文件内；`npm run check` exit 0；记录结果 |
| P1 | Discovery：三个 tag 的 changelog 全节、`AGENTS.md`/workflows/`scripts` diff、`apps/p4/docs` 新结构、`packages/*` 关键源码定位 | `0018`、`0019`、`0020` 三条记录齐备，每条含按包拆解与对语料的影响评估 |
| P2 | 台账 re-pin：三份 `corpus.json` → `v1.10.0`；逐条修 stale；`checkedAt` 全量；重渲染三份 `render.md` | `verify-evidence --tag v1.10.0` 三语料 0 stale |
| P3 | 内容层：按 §4 逐页改写 | 逐页 diff 与 §1.3 的事实一致；新增能力写进拥有它的页 |
| P4 | 门禁与维护页：extension 语料 `BASELINE_TAG`、外链、`_coverage` 新一轮；`_digested/_evidence/PLAN.md` 流程行 | `verify.mjs` + `verify.test.mjs` 全绿；`check-prose` 0 违规 |
| P5 | 总验证 | §5 全部通过 |
| P6 | 收尾：三语料 README 基线声明、`_digested/README.md` 版本史、本计划标记完成、carry-over 列表 | 最终报告 |

## 4. 内容层清单

### 4.1 `_pi_extension_agent_ready_development`（145 条 / 430 源，53 stale）

- **卷一 02–05（最大工作量）**：E129、E130、E132、E133、E135、E137、E138、E139、E140 依赖 `apps/p4/docs/{process,testing,chord-practices,things-decisions,names}.md`。按 D4 逐条处理：先在新文档里找同义表述（`developing.md`、`base.md`、`data.md` 等），找不到的改写判断与限度。
- **卷一 01 / 卷三 01**：`AGENTS.md` 的 p2 daemon 规则新增、「Working on p3」删除、p4 一节改写。
- **卷二 03 扩展点地图**：`registerPendingNamespace()`/`getPendingNamespaces()`、`getAllTools()` 的 `outputSchema`、system prompt 的 `model` 段、symlink/大小写去重；E084 的 namespace 引文需换。
- **卷二 04 monorepo**：apps 结构变化（p3 三件套删除、p4-mac/p4-windows 新增）；包数仍 12；宿主提供包清单复核。
- **卷三 05 成本合同**：`./images/fit` 预算 100 → 102。
- **卷四 03 check 管线**：`test.sh` 接受参数（`scripts/test-suite.sh`），E042 引文失效；check 链仍 9 步。
- **卷四 04 CI 矩阵**：`test` 改 `os × name` 8 job、macOS 走 `test.sh`；`preview-packages` cleanup 改 `delete` 事件；`p2-cloud-bundle.yml` 删除、`p4-mac.yml` 新增。
- **卷四 07 发布**：release skill 新增 p4-mac daemon pin 步骤。

### 4.2 `_digested`（台账 0 stale，正文必须改）

- `README.md` 基线与包表；`architecture-next/apps-p2-p3.md` 的 app 结构（p3 三件套删除、p4-mac/p4-windows 新增）；p4 文档重组后的入口。
- `architecture-next/chord.md`：1.9.0 插件布局（`chord.plugins`、按文件夹路径命名）、link 协议 v5、类型品牌、`clearStaleLock` 删除、`processLock` 在 AIX/SunOS 抛错；1.9.1 页面 base bundle 改 ES module 与 lazy page modules；1.10.0 host package 另一路径被拒。
- durable / codemode / mcp / env / ai / tui 对应专题：pending namespaces 与 `pi.tool` v5、codemode `api()` 与 discovery、mcp 的 `isMcpInputSchemaDeclarable` 与 Windows 进程树、env 的目录迁移与 kept terminals、ai 的 `rank`/`label`/google-ai-ultra/GPT-6.3 Astra/`claudeCodeToolNames`、tui 渲染性能。
- 根规则与流程：p2 daemon 构建规则、p3 分区规则删除、release skill 的 p4-mac 步骤、CI 矩阵与 `test.sh` 参数化。

### 4.3 `_faq_on_digested`（7 stale）

- 先修台账 7 条（E043、E110、E114、E179、E195、E213），再按影响矩阵核对对应问答页（默认模型/登录、治理增量、SDLC 证据、research 页的 `codemode.inlineBudget`）。

## 5. 验证与完成判据

- `npm install --ignore-scripts`、模型数据刷新、`npm run build`、`npm run check`（合入后）。
- 三语料 `verify-evidence.mjs --tag v1.10.0`：**全部 0 stale**。
- extension 语料 `verify.mjs` + `verify.test.mjs` 全绿；`check-prose.mjs` 0 违规。
- 三语料 README 基线声明一致指向 `v1.10.0`；三份 `corpus.json` 同步；外链 tag 全部改写。
- 三条 Discovery 记录 + 本计划 + `_coverage` 本轮记录齐备。

## 6. 风险与 carry-over

- **卷一的判断可能需要改写**（D4），不是换证据链接；取舍写在该页与限度页。
- **post-tag 不追**：`v1.10.0` 之后的 main tip 不纳入。
- **p4 / p4-mac 套件**需要 Node 26 与 macOS；本机不跑，只做静态核对。
- **合入后的环境依赖**：`npm install`/模型数据/`npm run build` 若因网络失败，记录并继续文档工作（台账核验不依赖它们），在最终报告写明。

## 7. 执行结果（2026-12-12）

| 阶段 | 结果 |
|---|---|
| P0 | `git merge --no-ff v1.10.0` → `2c30940e1`，零冲突；`npm install --ignore-scripts` 成功（Node 引擎警告：某包要求 >=26.3.1，本机 24.23.0）；`npm --prefix packages/ai run hydrate-model-data` 成功；`npm run build` 成功；`npm run check` **exit 0**（biome 报 2 条 info，位于上游 `packages/chord/test/examples/`，非本轮改动） |
| P1 | `0018-v1.8.0-to-v1.9.0.md`、`0019-v1.9.0-to-v1.9.1.md`、`0020-v1.9.1-to-v1.10.0.md` 三条记录齐备 |
| P2 | 三份 `corpus.json` → `v1.10.0`/`23b38e60d`；extension 语料 11 条 claim 重新取证（53 stale 源 → 0），`_faq_on_digested` 7 条 stale 源 → 0，`_digested` 0 stale；`checkedAt` 全量；三份 `render.md` 重渲染 |
| P3 | extension 语料按 §4.1 逐页改写（含卷一 02–05 的重新判断）；`_faq_on_digested` 的 README、01、12 三页；`_digested` 的 README、`architecture-next/{README,apps-p2-p3,chord,durable-and-storage}`、`test-strategy/README` |
| P4 | `verify.mjs` 的 `BASELINE_TAG` → `v1.10.0`、外链 tag 改写；`_coverage` 0023 轮；`_digested/_evidence/PLAN.md` 加 R14 行 |
| P5 | `verify.mjs` 96 文件全绿；`verify.test.mjs` 全绿；三语料 `verify-evidence --tag v1.10.0` 全部 0 stale；`check-prose` 0 违规 |
| P6 | 三语料基线声明一致指向 `v1.10.0`；本页标记完成 |

### carry-over

- extension 语料卷一的三张流程图（`adversarial-review-loop.svg`、`human-agent-swimlane.svg`、`cost-shift.svg`）仍画旧流程，未重绘。
- `_digested` 的 `test-strategy/README.md` 其余计数（Vitest 配置数、子包数、文件行数）仍是旧基线口径，未在本轮重核。
- `_digested` 的 `integration/07-chord-and-facets.md`、`extensions/02-Expansion/2.5_second_axis_facets.md`、`orchestration/README.md`（`codemode.inlineBudget` 旧默认值）、`agent/01-Anatomy/1.3_Tool_Registry.md`（`outputSchema`/`label`）等页有 v1.9/v1.10 相关事实未逐条更新。
- p4 / p4-mac 套件需要 Node 26 与 macOS，本机未跑。
- post-tag（`v1.10.0` 之后）不纳入。

# 同步计划 0021：v1.10.0 → v1.11.0

**日期**: 2026-12-22
**起始基线**: `v1.10.0` = `23b38e60d`（merge `2c30940e1`）
**目标 tag**: `v1.11.0` = `968e93846`（2026-12-21；`upstream/stable` 同步指向此提交）
**口径**: 钉 release tag `v1.11.0`，**不追 `upstream/main` tip**（`44c44ee218`，领先 32 commits）。
**前置 Discovery**: [`0021-v1.10.0-to-v1.11.0.md`](0021-v1.10.0-to-v1.11.0.md)
**状态**: 已完成（见 §4 执行结果）

## 0. 目标与完成判据

1. `git merge --no-ff v1.11.0` 合入 `ethan`；执行 `npm install --ignore-scripts`、`npm --prefix packages/ai run hydrate-model-data`、`npm run build`、`npm run check`（如实记录本机 Node `v24.23.0` 与 `apps/roam` `engines.node >= 26.15.1` 的实际运行结果）。
2. 更新取证工具：
   - `_digested/_evidence/tools/extract-repo-facts.mjs`：改读 `apps/roam/docs/things-decisions.md`、`apps/roam/` `mutations.ts` 及 `scripts/check.mjs` 的 `STEPS`，生成 `repo-facts.v1.11.0.json`。
   - `_pi_extension_agent_ready_development/verify.mjs`：`BASELINE_TAG` → `"v1.11.0"`，`COUNT_FACTS` 的 `check 步数` → `14`（根 10 + roam 4）。
   - `_digested/_evidence/tools/verify-all-corpora.mjs`：默认 `baselineTag` → `"v1.11.0"`，补充 `apps/p4`、`p4-mac`、`p4-windows`、`p4-mac.yml`、`model-type-comparison.grit` 过期引用检查。
3. 三套语料台账全部 re-pin 到 `v1.11.0`（`968e93846`），清零 79 条 stale 源（`_digested` 6、`_faq_on_digested` 24、`_pi_extension_agent_ready_development` 49），重渲染三份 `render.md`。
4. 三套语料正文、外链和 SVG 全部与 `v1.11.0` 对齐（不是仅做查找替换）：
   - **`_digested`**：基线与包表、`apps-p4.md` → `apps-roam.md`（保留或重定向内部入站链接并更新所有引用）、`chord.md`（store v4、schema 懒校验、`watch()` 等待初值、`CodeCache`、`HostExports`、`select`/stack、磁盘比对 dirty）、`durable-and-storage.md`（`abort()` 返回 `{ withdrawn }`、codemode parking、`subject()`、`onRunEnd()`、`recordUsage()`）、`env-daemon.md`（`TerminalForeground`、`pi-env http`、Windows ConPTY/kept terminals、install/uninstall）、`agent/05-Infra/5.1_AI_API_Layer.md` / `5.2_AI_Auth_Subsystem.md` / `5.4_TUI_and_Modern_CLI_Surfaces.md`（Opus/Sonnet 5.6、Gemini Helium、Clef 2、`catchRedirect`、`#11692`、`Spacer.render()`、增量 `Editor`、帧限频）、`harness/05-Design-Causality/*`、`test-strategy/*`、`trajectory/02-*`、`orchestration/*` 及相关 SVG。
   - **`_pi_extension_agent_ready_development`**：卷一（`apps/roam/docs/process.md` / `testing.md` / `things-decisions.md` / `names.md` 对齐）、卷二（`apps/roam`、`@earendil-works/pi-roam`、`./v1*` 插件 API、Node 26 门槛、新扩展点与模型能力）、卷三（`AGENTS.md`、14 步并行 check、`./images/fit` 102 → 103）、卷四（`scripts/check.mjs`、`scripts/test-all.mjs`、`scripts/git-hooks.mjs`、`.husky/pre-commit`、21 workflows、`pi-roam-*.yml`、`.pi/skills/release.md` 取消 npm daemon pin）、外链 tag 全部切到 `v1.11.0`、相关 SVG 更新。
   - **`_faq_on_digested`**：12 / 14 目录下受 `package.json`、`AGENTS.md`、`.husky/pre-commit`、`scripts/check-entry-graphs.mjs`、`apps/roam` 影响的问答页与 SVG 全部对齐，同时保留已有内容和结构。
5. 门禁全绿：
   - 三语料 `verify-evidence.mjs --tag v1.11.0`：全部 **0 stale**
   - `verify-all-corpora.mjs --tag v1.11.0`：**0 failure**
   - `_pi_extension_agent_ready_development/verify.mjs` 与 `verify.test.mjs`：**PASS**
   - `check-prose.mjs --include-digested`：**0 violation**
6. 收尾：更新 `_digested/_evidence/PLAN.md`、`00-corpus-maintenance.md`，核对 `git status` / `git diff --stat`（不自动 commit 语料改动，等待用户指示）。

## 1. 实测规模

| 维度 | 数值 |
|---|---|
| `v1.10.0..v1.11.0` commits | 3,329 |
| 改动文件 / 行 | 7,844 文件，+879,562 / −324,439 |
| 含 `p4`/`model-type-comparison.grit`/`v1.10.0` 引用的语料文件 | `_digested` 88、`_pi_extension_agent_ready_development` 68、`_faq_on_digested` 19 |
| 盲跑 stale 源 | `_digested` 6、`_faq_on_digested` 24、`_pi_extension_agent_ready_development` 49（合计 79） |
| 环境约束 | 本机 Node `v24.23.0`；`apps/roam` `engines.node` 为 `>=26.15.1`；根 `package.json` `>=22.19.0` |

## 2. 执行阶段

- **P0（仓库合入与构建）**：`git merge --no-ff v1.11.0` → `npm install --ignore-scripts` → `hydrate-model-data` → `npm run build` → `npm run check`（记录结果）。
- **P1（机器事实快照与工具适配）**：更新 `extract-repo-facts.mjs` 并生成 `repo-facts.v1.11.0.json`；同步更新 `verify.mjs` 与 `verify-all-corpora.mjs`。
- **P2（三套语料证据台账 re-pin）**：更新三份 `corpus.json`，逐条修复 79 条 stale 源（保留既有 claim id 与语义，不丢细节），重渲染三份 `render.md`，跑 `verify-evidence.mjs --tag v1.11.0` 到 0 stale。
- **P3（三套语料正文与 SVG 并行对齐）**：分三个互不重叠的目录并行推进（`_digested`、`_pi_extension_agent_ready_development`、`_faq_on_digested`），逐页核对 `v1.11.0` 真实源码与 `repo-facts.v1.11.0.json`。
- **P4（全量门禁与交叉审计）**：跑齐 4 套语料门禁，修到真绿；再核对 `git status`、`git diff --stat` 并汇总最终报告。

## 3. 风险与守则

- **保留既有锚点与标识符**：修改标题前先 `grep` 入站 `#slug`；清理版本号/旧路径时不误删 commit hash、轮次编号或代码标识符；不擅自破坏引用块内的空行/单 `>` 行。
- **`apps/p4` → `apps/roam` 语义判断**：正文中的「`p4` 是当前现役主力」全部改为 `apps/roam`（`Pi Roam`），历史溯源（`_change_log/`、`_coverage/`、`## 版本史`、`<!-- archive -->`、`<!-- snapshot -->`）保留原话。
- **Node 26 边界如实报告**：若 `npm run check` 中 `apps/roam` 的某一步因 Node `v24.23.0` 失败，不绕过、不修改源码，在报告中如实给出命令和输出。
- **不擅自提交语料改动**：除 `git merge --no-ff v1.11.0` 本身外，不 commit 其他改动。

## 4. 执行结果（2026-12-22）

| 阶段 | 结果 |
|---|---|
| P0 仓库合入与构建 | `git merge --no-ff v1.11.0` → `d804666bf9`，**零冲突**；`npm install --ignore-scripts` 成功（仅 `EBADENGINE` 警告：`@earendil-works/pi-roam@1.11.0` 要求 Node `>=26.15.1`，本机 `v24.23.0`）；`npm --prefix packages/ai run hydrate-model-data` 成功；`npm run build` 成功（含 `packages/coding-agent/dist/bundle` 93 files / 9.9 MiB）；`npm run check` **13/14 步通过**（含全部 4 步 `roam` 检查），仅根 `tsc` 因实时拉取的 `amazon-bedrock` 目录移除了 `anthropic.claude-haiku-4-5-20251001-v1:0` 在上游 `packages/ai/test/providers.test.ts(133,44)` 报 TS2345（未改上游源码）。 |
| P1 工具与快照 | 更新 `extract-repo-facts.mjs` 并生成 `_digested/_evidence/repo-facts.v1.11.0.json`（`checkSteps: 14`、`workflows: 21`、`vitestConfigs: 18`、`durableHarnessFiles: 27`、`durableSpecLines: 7743`、`aiApiFiles: 57`、`roamMutationsFiles: 27`、`roamMaxDecision: 273`）；更新 `verify.mjs`（`BASELINE_TAG = "v1.11.0"`、`check 步数 = 14`）、`verify.test.mjs`、`verify-all-corpora.mjs`（默认 `v1.11.0` + 增补 `apps/p4*`、`p4-mac.yml`、`model-type-comparison.grit` 守卫）。 |
| P2 台账 re-pin | 三份 `corpus.json` → `v1.11.0` / `968e93846`；清零 79 条 stale 源并顺手补正 `_faq_on_digested` `E134`（Chord 27 个子路径导出含 `./files`）；三份 `render.md` 重渲染；`verify-evidence.mjs --tag v1.11.0` 全部 **0 stale**（`_digested` 34/39、`_faq_on_digested` 223/233、`_pi_extension_agent_ready_development` 145/466）。 |
| P3 正文与 SVG | `_digested`：46 个 `.md`（含 `apps-p4.md` → `apps-roam.md` 重命名）+ 20 个 `.svg`；`_pi_extension_agent_ready_development`：78 处改动文件（全量正文、外链 `v1.11.0`、48 个 `.svg` 齐平、`00-corpus-maintenance.md` 记第 `0026` 轮）；`_faq_on_digested`：17 个 `.md` + 3 个 `.svg`（`09_package_ecosystem/svg/` 历史冻结未动）。 |
| P4 门禁验收 | `verify-all-corpora.mjs --tag v1.11.0`：**PASS (332 md, 145 svg, 0 failures)**（从 626 failure 清零）；`verify.mjs`：**PASS (101 files)**；`verify.test.mjs`：**pass 1, fail 0**；`check-prose.mjs --include-digested`：**0 violations**。 |

### 未做 / 已知边界

- `npm run check` 的根 `tsc` 失败位于上游 `packages/ai/test/providers.test.ts:133`（因当日 `hydrate-model-data` 实时抓取的 `amazon-bedrock` 目录不再含 `anthropic.claude-haiku-4-5-20251001-v1:0`）；本轮未改动上游源码。
- 本机 Node 为 `v24.23.0`，未运行需要 Node `>=26.15.1` 的 `apps/roam` 全量测试套件。
- 改动的 SVG 均通过结构与 `verify-all-corpora` 检查，未执行 `rsvg-convert` PNG 目检。
- 所有语料改动均保留在工作树中，未执行 `git commit`。

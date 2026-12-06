# 同步计划 0016–0017：v1.6.1 → v1.8.0（含语料处置，已执行）

**日期**: 2026-12-06
**目标 tag**: `v1.8.0` = `867444aa6`（2026-12-03，当前 upstream stable；`upstream/stable` 与 tag 同一 commit）
**起始基线**: `v1.6.1` = `ef4a1cfcc`（本仓库 `ethan` 分支，`ceca43957` = v1.6.1 + 132 个本地提交，其中 119 个非 merge、几乎全是 `_digested` 文档）
**合入**: merge tag `v1.8.0` → `c2da52d0b`（2026-12-06，**一跳跨两 release**；分支此前从未单独 merge v1.7.0）
**冲突**: 3 个文件，全部是"本地已重复的上游修复"，解决方式是取上游整文件：
- `packages/ai/CHANGELOG.md`、`packages/coding-agent/CHANGELOG.md` —— 本地 `[Unreleased]` 条目与 upstream 1.7.0 release 段逐字重复（来源：0015 轮的 cherry-pick `b18ec60b2` = upstream `22f5f2995`）。
- `packages/ai/test/together-models.test.ts` —— 本地为 models.dev drift 改的模型引用，被 upstream 1.8.0 的 Kimi K3 版测试完全取代。
**合并后差异**: 工作树相对 `v1.8.0` 只剩三套本地语料 + `.pi`/`.gitignore`（365 文件、+50,867），`packages/ apps/ scripts/` **零差异**。
**Discovery 记录**: `0016-v1.6.1-to-v1.7.0.md` / `0017-v1.7.0-to-v1.8.0.md`（先于执行产出）

> **基线口径**：钉 release tag `v1.8.0`，**不追 main tip**。`v1.8.0..upstream/main` 还有 752 个 commit（tip `0cee95fcf`，2026-12-06），留给 0018。

---

## 0. 一句话结论

两个 release、**2,149 commits**、3,156 文件 **+400,040/−33,248**——体量是 0015 轮的 18 倍（commit 数），但**结构事件只有三个**：

1. **chord 授权单位换代**（0016 slice 15：`grantable`/`flags`，协议 v2 → 0017 `ticks`，协议 v4），同轮把 `defineState` 改成 `defineDocument`，并落地 cached tables / ordered members / facade / lists 重写。chord 单包 632 文件 +86,360/−11,289（落地跨度）。
2. **`apps/p4` 出现、p3 冻结**（0017）：p4 从 p3 的 base/runner/control 逐字拷贝起步，接管 target API 与全部指南（`apps/p4/docs/`）；p3-mac（SwiftUI）与 p3-windows（WinUI 3）是 p3 的壳。p4 单版本就 762 文件 +148,221。
3. **coding-agent 三条名字/默认值级 Breaking**（0017）：`getShellConfig().commandTransport`、`SessionManager.open(path)` 的目录语义、`openrouter-images` 改名/换义；外加 MCP `2026-07-28` stateless revision 与 `pi.appendUsage()`。

## 1. 验证结果

| 判据 | 结果 |
|---|---|
| `npm install --ignore-scripts` | 成功（37s；用 `--cache /tmp/npm-cache-pi` 绕开 `~/.npm` 的 root-owned 缓存） |
| `npm --prefix packages/ai run hydrate-model-data` | 成功（merge 后必须重跑：`src/providers/data/` 被 gitignore，merge 不刷新） |
| `npm run build` | 成功（`dist/` 是根 check 的前置：`packages/mcp` 新增的 `./config-schema` 只解析到 `dist`） |
| `npm run check` | **exit 0**（biome 2,874 文件 / 9 步全过） |
| 三语料 `verify-evidence.mjs --tag v1.8.0` | `_digested` 34/34 · `_faq_on_digested` 213/213 · `_pi_ext` 125/125 — **全部 0 stale** |
| `_pi_ext` `verify.mjs` + `verify.test.mjs` | 45 files, all rules pass；测试 1/1 pass |
| `check-prose.mjs`（默认范围：FAQ + extension；`_digested` 按工具说明是版本追踪层，不在强制范围内） | 0 violation（强制范围内的两套语料） |

**唯一需要 post-tag 例外**：`packages/ai/test/context-overflow.test.ts` 的 `mistralai/mistral-large` 在 v1.8.0 后从 OpenRouter 目录消失，导致 tag 本身 `tsc` 失败——与 0015 轮的 #12552 同类。按 upstream 的同一个修复（`ab8525f0c`，ERNDL-1537）改成 `mistralai/mistral-large-2512`。**未 cherry-pick、未提交**，只改一行。

## 2. 语料处置

### `_digested/`

- **README**：基线 v1.8.0；包表 chord/durable 行重写；版本史新增第十三轮段（v1.6.1→v1.8.0 的判断五条）。
- **architecture-next**：`chord.md` 补 1.7/1.8 能力面（ticks、cached tables、ordered、facade、base changes）、协议 v4、`defineDocument`、src 367 个 `.ts`、docs 5,022/4,793/711 行、示例 258 个；`apps-p2-p3.md` 重写为六 app 结构（p2/p3/p4 + 三套原生壳、端口与冻结状态）；`durable-and-storage.md` 补 `flushDir`、纯文本索引（schema 3）、pi-images、spec 7,351 行；`README.md` 更新三页摘要与入口。
- **harness**：`3.4` 补 0016/0017 两行规则史、v1.8.0 check 链口径、第三条纵深判断（第一条"性能成本"型规则）；`README.md` 版本史加 0016/0017 段。
- **agent**：`5.3` 删除 telemetry 失效结论（`PI_TELEMETRY` 已删、attribution 恒发）；`5.1` 追加 v1.6.1–v1.8.0 横幅（`pi-image`、`openrouter-images` 换义、图像成本、sessionId、默认模型）；`4.5` 补 Windows `commandTransport: "env"` 与 `PI_BASH_COMMAND`。
- **integration**：`06` 更新决策协议为三种（`pi-messages`/`pi-decision`/`pi-image`）、新增图像生成行、MCP 行补 `2026-07-28`/`$schema`。
- **trajectory**：`02` 补 `SessionManager.open` 的 1.8.0 目录语义与 `getCustomSessionDir()`。

### `_faq_on_digested/`

- README 基线 v1.8.0 + 0016/0017 增量段。
- `01` 默认模型再平移（Cloudflare→GLM 5.3、ant-ling→Ling-3.1、Qwen→qwen4-max、opencode→Kimi K3.1 Pro）+ `/model` 的 llama.cpp 来源 + 图像/决策模型。
- `02` `PI_TELEMETRY` 对照失效（改为"历史开关已删"）+ 键位常量改名。
- `12` 新增 0016/0017 治理增量段（序列化比较规则、常量改名、p4 节、check 链不变、release bump 改调根脚本）。
- `13` `SessionManager.open` 的目录语义变化。
- 台账：2 条 stale 修复（`AGENTS.md` 引文随新规则变化、durable `package.json` exports 新增 pi-images 三子路径），全量 `checkedAt` → v1.8.0，重渲染 `render.md`。

### `_pi_extension_agent_ready_development/`

- `verify.mjs` `BASELINE_TAG` → `v1.8.0`；`corpus.json` 同步；根/三卷 README、00-index、sdlc README 的外链 tag 改写。
- 卷二 07 页：`release.mjs` 的 bump 改为调用根脚本 `npm run version:<target>`（v1.8.0 现文）。
- 卷三 07 页："12 包 / 11 公开"改注 v1.8.0 仍为此构成。
- `_coverage/00-corpus-maintenance.md`：钉定基线 + 0019 轮记录。

## 3. 遗留与下一轮（0018）

- **post-tag 752 commit 未纳入**（`v1.8.0..upstream/main`，tip `0cee95fcf`）：chord events slice、cached tables 的延伸、p4 的持续构建都在其中；按"只追发布版本"口径不纳入。
- **`apps/p2` / `apps/p3` / `apps/p4` 不在根 check 与根测试内**：本轮只跑根 check；p4 需要 Node 26.3.1（本机 24.23.0），未跑其自带套件。
- **`_digested/_evidence/PLAN.md` 的流程表未加 R13 行**（本轮沿用 R11/R12 的规则，无新流程）。
- **本地一行修复未提交**：`packages/ai/test/context-overflow.test.ts` 的模型 id（见 §1）。

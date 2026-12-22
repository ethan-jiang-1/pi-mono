# Agent 入口规则：AGENTS.md 与 CONTRIBUTING.md

pi-mono 对没来过的 coding agent 的全部入口合同由两个文件承担：根目录 `AGENTS.md`（170 行、2,935 词、15 节，开发规则，人与 agent 共用）与 `CONTRIBUTING.md`（贡献哲学与门槛）。本页逐条检视现行内容；证据坐标见 `../_evidence/render.md`。**以下除标注外均为主仓要求**——它们只在 pi-mono 内有效；独立扩展仓需要自定等价物，本页在每组末尾给出建议（扩展仓建议，本语料归纳）。

## 规则的入口约定

![AGENTS.md 与 CONTRIBUTING.md 解剖：常驻规则与按需指针的切分](./figures/agent-entry-anatomy.svg)

仓库要求 agent 从仓库根运行，使 `AGENTS.md` 被自动拾取，并明确「你的 agent 必须遵守该文件的规则与指南」（[E001](../_evidence/render.md#e001)）。规则同时要求用户提问先答后改、技术散文、直接简洁（[E002](../_evidence/render.md#e002)）——风格条款与行为条款写在同一份文件里。

## 命令纪律

主仓对 agent 能跑什么命令划了硬边界：

> After code changes (not docs), and before every commit: `npm run check` at the repository root (full output, no tail). It covers `packages/*` and `apps/roam` (not `apps/p2`), its checks side by side: Biome over the files changed against `origin/main` (`npm run check:all` lints every file, as CI does), TypeScript incremental (its build info in `node_modules/.cache/check`), the repository's own checks.
>
> — AGENTS.md（[E003](../_evidence/render.md#e003)）
>
> Run `npm run build` whenever something needs built output (`dist/`): tests or benchmarks that import built packages, Durable's workerd suite. The full suites of Chord and Durable need it: Chord's tests that start Node processes or bundle with esbuild load workspace packages from `dist/` (the rest run from source by its vitest config), and Durable imports pi-ai's `utils/*`, which have no source export. Never use it to type check or lint: that is `npm run check`, the preferred check.
>
> — AGENTS.md（[E004](../_evidence/render.md#e004)，v1.5.1 起补 Chord/Durable 完整套件需先 build 的说明）
>
> `apps/p2` is outside the root check and the root tests. After p2 changes also run `cd apps/p2 && npm run check`; p2's suite is `cd apps/p2 && npm test` (TUI tests need Node 26, browser tests need `CHROMIUM_BIN`).
>
> — AGENTS.md（v1.5.1 新增；apps/p2 在根 check/测试之外，自带入口）
>
> A source checkout has no pi-env daemon binary: build it with `npm --prefix packages/env run build:daemon` (Cargo) before running p2 or its file completion tests, and again after changes to `packages/env/daemon`. Without it local sessions have no `@` file completion.
>
> — AGENTS.md（v1.9.1 新增；源码 checkout 没有 pi-env daemon，p2 与文件补全测试前要先用 Cargo 构建）

要点：`check` 是 14 步并行 lint/格式/类型与约束检查（覆盖 `packages/*` 与 `apps/roam`，本地 Biome 仅查相对 `origin/main` 的改动文件；`npm run check:all` 查全量）且**不跑测试**；全量 vitest 套件含 e2e（存在 endpoint/auth 环境变量时激活），非 e2e 测试用根目录 `./test.sh`（显式要求 `PATH` 上有 `rg` 和 `fd`，仅跑 `packages/*`），或从包根跑单个测试文件（[E005](../_evidence/render.md#e005)）。`Commands` 一节还新增了四条实操约束：共享 worker（`isolate: false`）测试不得污染模块状态、需隔离的测试标 `// vitest: isolated (<why>)`；禁止用 `sleep N` 轮询等待后台进程；Pi Roam 测试必须走 `cd apps/roam && npm test -- <files>`（禁止直跑 `node --test` 或自设 `TMPDIR`）；Git hooks 由 `scripts/git-hooks.mjs`（在 `prepare` / `build` 中）自动把主 checkout 的 `core.hooksPath` 设为 `.husky`。测试本身的边界：

> For `packages/coding-agent/test/suite/`, use `test/suite/harness.ts` + the faux provider. No real provider APIs, keys, or paid tokens.
>
> — AGENTS.md（[E006](../_evidence/render.md#e006)）

> When regressions tests for fixing a github issue, add a comment with the github issue number next to the test.
>
> — AGENTS.md（[E007](../_evidence/render.md#e007)）

临时脚本不允许内嵌在命令里，必须写成 `/tmp` 下的文件、跑完删除（[E008](../_evidence/render.md#e008)）。faux provider 让 agent 的测试验证不消耗付费 token，这是「agent 可持续参与」的经济前提之一。

**扩展仓建议**：自定一份「agent 命令白名单/黑名单」——明确哪个检查命令是安全的、哪些命令（build、发布、付费 API）必须用户显式请求，并规定 ad-hoc 脚本的存放位置与生命周期。

## 依赖与安装安全

主仓把依赖与 lockfile 变化当作受评审代码（主仓要求）：

> Treat npm dep and lockfile changes as reviewed code. Direct **registry** deps, **including internal workspace deps**, stay pinned to exact versions.
>
> — AGENTS.md（[E009](../_evidence/render.md#e009)）

> Hydrate/update locally with `npm install --ignore-scripts`; clean/CI-style with `npm ci --ignore-scripts`. Don't run lifecycle scripts unless the user asks.
>
> — AGENTS.md（[E010](../_evidence/render.md#e010)）

带生命周期脚本的新依赖必须经评审并加入 install-lock 生成脚本的显式 allowlist，「绝不悄悄加入」（[E011](../_evidence/render.md#e011)）。lockfile 提交被 pre-commit 拦截，除非设置 `PI_ALLOW_LOCKFILE_CHANGE=1` 且用户想提交（[E011](../_evidence/render.md#e011)）。这些是运行时事实层面的 hook 行为与主仓要求的组合；对 agent 的含义是：依赖变更天然属于「须人确认」类别。

**规则已收紧**：规则从「外部依赖」扩到「所有 registry 依赖（含内部 workspace 包）」；`scripts/check-pinned-deps.mjs` 已删掉内部包豁免，仓库内实测无 `^`。另有一条与模型相关的规则：生成数据目录 `packages/ai/src/providers/data/` 已 gitignore，「never stage it, and don't look for it in git history」（[E022](../_evidence/render.md#e022)）。

**扩展仓建议**：至少固定两件事——registry 依赖 exact pin 策略（含内部包），以及「agent 不得自行新增带安装脚本的依赖」的规则；扩展仓若向用户分发 package，依赖面就是攻击面（见 [04](../02-extension-development/04-monorepo-taxonomy.md)）。

## Git 多会话规则

提交本身是须用户显式请求的动作（主仓要求）：

> Never commit unless the user asks.
>
> — AGENTS.md（[E012](../_evidence/render.md#e012)）

主仓直接假设多个 pi 会话在同一工作树并发工作，因此 git 操作被限制在「只碰自己的文件」：

> Only commit files YOU changed in THIS session.
>
> — AGENTS.md（[E013](../_evidence/render.md#e013)）

> Stage explicit paths (`git add <path1> <path2>`); never `git add -A` / `git add .`.
>
> — AGENTS.md（[E013](../_evidence/render.md#e013)）

一批命令被绝对禁止，因为它们会毁掉其它会话的工作或绕过检查（[E014](../_evidence/render.md#e014)）：`git reset --hard`、`git checkout .`、`git clean -fd`、`git stash`、`git add -A`、`git add .`、`git commit --no-verify`；此外永不 force push（[E014](../_evidence/render.md#e014)）。rebase 冲突只允许解决自己改过的文件，否则中止并询问用户。commit message 格式固定为 `{feat,fix,docs}[(ai,tui,agent,coding-agent)]: <message>`（[E015](../_evidence/render.md#e015)）。

**扩展仓建议**：即使只有单会话，显式路径暂存与禁用 stash/reset 仍值得保留——它们防的是「agent 顺手清掉了用户未保存的工作」这类不可逆事故；多 agent 并发则让这些规则从谨慎变为必需。

## 贡献哲学与门槛

`CONTRIBUTING.md` 的哲学段定义了核心范围纪律（主仓要求，详见 [05](./05-scope-discipline-and-cost-contracts.md)）：

> First things first: **pi's core is minimal**.
>
> — CONTRIBUTING.md（[E016](../_evidence/render.md#e016)）

> If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.
>
> — CONTRIBUTING.md（[E016](../_evidence/render.md#e016)）

The One Rule 把理解义务放在提交者身上：

> **You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.
>
> — CONTRIBUTING.md（[E017](../_evidence/render.md#e017)）

> Using AI to write code is fine. Submitting AI-generated slop without understanding it is not.
>
> — CONTRIBUTING.md（[E017](../_evidence/render.md#e017)）

贡献门槛是缓冲式的：新贡献者的 issue 与 PR 默认自动关闭（[E018](../_evidence/render.md#e018)）；维护者在 issue 上回复 `lgtmi`（解锁后续 issue）或 `lgtm`（解锁 issue 与 PR），命令必须在回复开头或结尾（[E019](../_evidence/render.md#e019)）。开 PR 前必须已获 `lgtm`；提交前 `npm run check` 与 `./test.sh` 都必须通过（[E020](../_evidence/render.md#e020)）；贡献者不得改 `CHANGELOG.md`，条目由维护者合并时添加（[E021](../_evidence/render.md#e021)）。这些是 pi-mono 应对 issue 量的自保制度（其 FAQ 明说 auto-close 是给维护者审阅缓冲），不是对贡献者的通用要求。

**扩展仓建议**：扩展仓通常没有同样的流量压力，可自定更轻的门槛；但「理解义务 + 自动检查全过再提交」这一组合是任何仓都可直接沿用的最小内核（仓库自定范围）。

## 代码质量、评审与分区规则

上面各节覆盖命令、依赖、Git 与贡献门槛。`AGENTS.md`（[E131](../_evidence/render.md#e131)）还有几块，原先没有在本页展开（主仓要求）：

- **Conversational Style**：先回答问题再改代码；回应反馈时先表态同意或反对；解释非平凡设计用「问题、具体例子、方案」的顺序。
- **Code Quality**：不加运行时检查已有类型保证的值；联合类型用 `kind` 标签而不是 `in`；不用序列化比较值；单处使用的一行辅助函数内联；不写内联 import；只用可擦除的 TypeScript 语法；先看同类实现再提修法；删除看似有意的代码前先问；不保留向后兼容，除非用户要求。
- **Chord v2 Code Style**：一文件一个概念、导出函数写一行文档注释、缓存只用 `WeakMap` 并配 GC 测试、每个切片加可运行示例、延后的工作登记到 `slices.md` 的 Carry-over 一节。
- **Reviews**：多个评审者汇报时，等全部到齐再给一份汇总。
- **分区规则**：写 p2 插件、做 p2 界面（路由到 `p2-ui` skill）、做 Pi Roam（标题已由 `Working on p4` 改为 `Working on Pi Roam`），都要求先通读指定文档再动手；Pi Roam 一节要求「按 `apps/roam/docs/README.md` 给出的 reading path 读」，原来的「Working on p3」一节已随 p3 删除。

这些规则大多没有对应的脚本：`biome.json` 里 `noExplicitAny` 是关闭的，而规则文本写「No `any`」。它们靠评审执行。这种取舍的含义、证据与限度，见 [规则的读者变了](../01-agent-era-engineering/01-who-the-rules-are-for.md) 与 [质量靠能失败的东西](../01-agent-era-engineering/02-quality-by-things-that-can-fail.md)。

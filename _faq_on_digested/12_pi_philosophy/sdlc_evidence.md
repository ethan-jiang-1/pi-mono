# Pi SDLC 证据账本：需求准入、实施、质量、供应链与发布恢复

工程口号和真实门禁之间常常隔着巨大的执行落差——比如把本地 `pre-commit` 当成 CI 必过项，或者把 `release` 脚本的失败恢复误读为“全局回滚”。本账本严格区分**文档宣称**、**代码自动执行**与**审阅推断**，完整还原 Pi 的软件开发生命周期闭环。

![Pi 理念五支柱与五份专题证据映射图](figures/pi-philosophy-pillars.svg)

**先记住 4 个核心判断**：

- **准入 gate 只拦贡献资格、只在 `opened` 触发**：`issue-gate.yml` 与 `pr-gate.yml` 不检查技术可行性也不跑 `npm run check`；`lgtm` 不代表代码质量批准。
- **`npm run check` 是 14 步并行静态与图门禁，不是全量测试**：由 `scripts/check.mjs` 并行跑 10 步根检查（Biome `--changed`、模型类型比较、`pinned-deps`、`runtime-deps`、`ts-imports`、`entry-graphs`、`install-lock`、增量 `tsc`、增量 `examples tsc`、browser smoke）+ 4 步 `apps/roam` 检查。
- **供应链控制分层且保留明确豁免面**：直接 registry 依赖（含内部包）exact pin、lockfile integrity、`--ignore-scripts`、allowlist（当前仅 `protobufjs@7.6.6`）与逐包 pack 消费端验证各自负责不同风险；`PI_ALLOW_LOCKFILE_CHANGE` 是有意的人工豁免。
- **代码发布与模型目录数据发布是两条独立链**：`publish-model-catalog.yml` 按 SHA-256 revision 独立验证并发布，不由普通 `npm run check` 或 `npm test` 触发。

---

## 深水区：八节完整 SDLC 静态证据与触发边界

## 0. 范围、证据等级与阅读边界

- **核对基线**：初稿核对自 `0834f00835992629a6f84d9498e7ea427049981c`，现已全量对齐本目录统一基线（见 [`_evidence/corpus.json`](../_evidence/corpus.json) 与 [目录索引](../README.md)）。本文只使用仓库内文档、工作流、脚本、清单和测试代码；不把 `_digested/` 的二手分析当作事实来源，也不推断作者未写出的意图。
- **证据等级**：
  - **文档宣称**：`CONTRIBUTING.md`、`AGENTS.md`、`.pi/skills/release.md` 等写出的规则。
  - **代码自动执行**：工作流、hook、脚本中可观察的条件、命令和失败行为。
  - **审阅推断**：将前两类证据连接起来的工程结论；不等同于作者意图或跨版本保证。
- 本次**没有运行** build、test、install、audit、release 或发布命令；以下是静态审阅的配置与代码事实。
- 现有理念专题主要解释核心最小、可扩展、上下文控制、可观察和责任边界；本账本补出其没有系统展开的研发治理和交付闭环。它不否定现有专题中已核实的运行时边界。

## 1. 需求与贡献准入：从公开规则到自动门禁

### 1.1 文档宣称

`CONTRIBUTING.md` 明确把核心最小化作为贡献哲学：不属于 core 的能力应成为 extension，膨胀 core 的 PR 可能被拒，新增 hook 也要讨论其维护和交互成本（**文档宣称**：[E025](../_evidence/render.md#e025)）。贡献者必须理解自己的代码；使用 AI 可以，但提交自己不能解释的生成代码会被关闭（**文档宣称**：[E026](../_evidence/render.md#e026)）。

新贡献者的 issue/PR 默认自动关闭，维护者通过 `lgtmi`（issue）或 `lgtm`（issue+PR）批准；只有 `lgtm` 给 PR 提交权（**文档宣称**：[E027](../_evidence/render.md#e027)）。issue 还必须使用模板、短而具体、说明影响和复现/实现意图（**文档宣称**：[E028](../_evidence/render.md#e028)）。

提交 PR 前文档要求已获维护者 `lgtm`，并且 `npm run check` 与 `./test.sh` 都通过；贡献者不得编辑 `CHANGELOG.md`（**文档宣称**：[E029](../_evidence/render.md#e029)）。

### 1.2 代码自动执行与触发条件

- **Issue gate**：`.github/workflows/issue-gate.yml` 只在 `issues: opened` 触发（[E030](../_evidence/render.md#e030)）。工作流先跳过三个受信 bot，再接受 repo `admin/maintain/write` 协作者；否则从默认分支读取 `.github/APPROVED_CONTRIBUTORS`，只有 capability 为 `issue` 或 `pr` 的用户名放行，其余评论、加 `untriaged` 标签并关闭为 `not_planned`（[E031](../_evidence/render.md#e031)、[E032](../_evidence/render.md#e032)、[E033](../_evidence/render.md#e033)）。
- **PR gate**：`.github/workflows/pr-gate.yml` 只在 `pull_request_target` 的 `opened` 事件触发（[E034](../_evidence/render.md#e034)），不是每次 push/update 都重新执行。它允许受信 bot、具 `admin/maintain/write` 权限的协作者，或默认分支批准文件中的 `pr` capability；否则评论并关闭 PR（[E035](../_evidence/render.md#e035)、[E036](../_evidence/render.md#e036)）。
- **批准写入**：`approve-contributor.yml` 在 issue comment 创建时触发（[E037](../_evidence/render.md#e037)）；只有评论者具有 `admin/maintain/write`，且评论在开头或结尾匹配 `lgtmi`/`lgtm`，才改变 `.github/APPROVED_CONTRIBUTORS`，随后 bot commit/push（[E038](../_evidence/render.md#e038)、[E039](../_evidence/render.md#e039)）。

### 1.3 触发边界、反例和质量含义

- **代码事实**：PR gate 的触发器是 `opened`，所以它不是“每个 PR 更新都检查批准状态”的自动门禁；这里不能推断历史运行是否每次成功，也不能推断 GitHub 分支保护是否另有 required check（仓库文件没有提供该设置）。
- **代码事实**：gate 做贡献者资格关闭，不做需求技术可行性、复现质量或设计审查；这些仍由维护者后续 reopen/review 处理。工作流自身没有读取 issue template，也没有执行 `npm run check`（[E040](../_evidence/render.md#e040)、[E041](../_evidence/render.md#e041)）。
- **反例**：issue/PR 通过资格 gate 不代表 CI 已通过；CI 是另一个工作流且有不同触发器。将 `lgtm` 理解为代码质量批准会超出证据。
- **审阅推断**：需求入口被设计成“维护者筛选优先于开放 tracker”，而不是自动化需求验收系统；现有理念专题若只写“人承担理解责任”，会遗漏该具体准入机制及其事件触发边界。

## 2. 实施规则：哪些是文字合同，哪些有机器门禁

### 2.1 文档合同

`AGENTS.md` 要求读文件后再做宽泛改动、避免猜外部 API、只使用可擦除 TypeScript 语法、代码修改后跑 `npm run check`；需要构建产物（`dist/`）时运行 `npm run build`（但不得用它替代 `npm run check` 做类型检查或 lint），仅 `npm test` 须经用户请求后再运行，且源码 checkout 跑 p2 或文件补全测试前须先用 Cargo 编译 pi-env daemon（**文档宣称**：[E042](../_evidence/render.md#e042)、[E043](../_evidence/render.md#e043)）。依赖规则要求直接 **registry** 依赖（含内部 workspace 包）exact version、安装使用 `--ignore-scripts`，lockfile 变化需审查；新增带 lifecycle script 的依赖必须进入显式 allowlist（**文档宣称**：[E044](../_evidence/render.md#e044)）。

### 2.2 `npm run check` 的真实组成

根 `package.json` 把 `check` 委派给 **`node scripts/check.mjs`**，并行执行 **14 步**（10 步根检查 + 4 步 `apps/roam` 检查），`npm run check:all` 对齐 CI 对全量文件执行 Biome（[E045](../_evidence/render.md#e045)）。根检查 10 步：(1) Biome 格式化/lint（`biome-check.mjs --write`，本地默认 `--changed` 对比 `origin/main`）、(2) `model type comparisons`（`scripts/check-model-type-comparison.mjs`，替代原 Biome Grit 插件）、(3) `pinned deps`、(4) `runtime deps`、(5) `ts imports`、(6) `entry graphs`、(7) `coding-agent install lock`、(8) 增量 `tsc --noEmit`、(9) 增量 `tsc --noEmit -p packages/coding-agent/examples/tsconfig.json`、(10) `browser smoke`；`apps/roam` 4 步：(11) `roam biome`、(12) 增量 `roam tsc`、(13) `roam machine paths`、(14) `roam mutation paths`（`test/mutation-paths.test.ts`）。根 `devDependencies.typescript` 为 `7.1.1-rc`。这不是“所有测试”或“构建产物验证”。

- `check-pinned-deps.mjs` 递归读取 package.json，忽略 `.git/dist/node_modules`，对 dependencies/devDependencies/optionalDependencies 中的**直接 registry** spec 要求 exact semver——**自 v1.3.0 起含内部 Pi 包**（v1.2.0 及更早会跳过内部包名）；非 registry specifier（`workspace:`/`file:`/`link:`/`portal:`/`git+`/`https:` 等）跳过，`npm:` alias 取别名目标校验（[E046](../_evidence/render.md#e046)、[E047](../_evidence/render.md#e047)、[E048](../_evidence/render.md#e048)）。
- `check-runtime-deps.mjs` 通过稳定 **TypeScript 7.1 API**（`typescript/ast`、`typescript/fs`、`typescript/sync`）只检查 public workspace packages 的 `src`，解析静态 import/export/require/import()，验证运行时包依赖声明，并拒绝被 build config 排除却被导入的源码（[E049](../_evidence/render.md#e049)、[E050](../_evidence/render.md#e050)、[E051](../_evidence/render.md#e051)）。它不证明动态字符串、外部服务、运行时行为或依赖安全。
- install-lock check 重新生成并逐字比较 `packages/coding-agent/install-lock`；生成器要求 lockfile v3、内部包版本一致、无 local/link/dev/extraneous entries，且 install scripts 只能来自 allowlist；还要求存在 platform-specific optional deps（[E052](../_evidence/render.md#e052)、[E053](../_evidence/render.md#e053)）。
- `.husky/pre-commit` 由 `scripts/git-hooks.mjs`（`prepare` / `build` 在主 checkout 配置 `core.hooksPath`，已移除 `husky` 依赖）管理，精简为 3 步：先跑 `check-lockfile-commit.mjs`，再跑 `npm run check`，最后重新 `git add` 此前 staged 且可能被格式化改写的文件（[E054](../_evidence/render.md#e054)、[E055](../_evidence/render.md#e055)）。原 `apps/p2` 触发块与重复的 `browser-smoke` 块已移除（browser smoke 已并入根 `npm run check`）。这里的“自动执行”仅适用于启用该 hook 的本地 commit；CI workflow 不调用 `.husky/pre-commit`。

### 2.3 lockfile gate 的质量边界

`check-lockfile-commit.mjs` 只在 staged `package-lock.json` 时工作；`PI_ALLOW_LOCKFILE_CHANGE=1/true/yes` 直接放行，若差异仅为 `packages/` workspace 元数据也放行，否则失败并要求人工审查新增/更新包、npm age gate、lifecycle scripts 和 install lock（[E056](../_evidence/render.md#e056)、[E057](../_evidence/render.md#e057)、[E058](../_evidence/render.md#e058)）。

- **反例**：lockfile gate 是本地 pre-commit 行为，不是 CI 中独立的 required check；CI 使用 `npm ci --ignore-scripts` 后跑 `npm run check`，而 `check-lockfile-commit` 需要 staged index，因而普通 CI 不会通过这个脚本验证 commit intent（CI 命令见 [E059](../_evidence/render.md#e059)）。
- **审阅推断**：仓库把“审查 lockfile 的责任”部分交给维护者和 hook，而不是完全自动化；`PI_ALLOW_LOCKFILE_CHANGE` 是有意的人工豁免面，不能表述为不可绕过的供应链门禁。

## 3. 测试与 CI：实际跑什么，没有跑什么

### 3.1 普通 CI 的实际检查

主 CI 在 push `main`、push `v*.*.*` tag 或面向 `main` 的 PR 触发（[E060](../_evidence/render.md#e060)），push 并发组按 `github.sha` 隔离且不取消（确保每个 release commit 都有独立 verdict 供 Mac 签名），现包含 5 类 job（全仓共 **21** 个 `.github/workflows/*.yml`，新增 `pi-roam-*.yml` 6 个、删除旧 `p4` mac workflow）：

1. `build-check`（`ubuntu-latest`）：Node 22、`npm ci --ignore-scripts`、`npm run build`、打包并上传 preview packages、`npm run check`、拉取最新 release tag 并运行 `npm run check:released-changelogs`（[E059](../_evidence/render.md#e059)）。
2. `pi-roam-checks`（`ubuntu-latest`，Node 26）与 `pi-roam-register-floor`（`node: 26.15.1`）：跑 Pi Roam 仓级检查、recipes 与示例插件校验，以及 `/v1/testing/register` 在最低支持 Node 版本上的兼容性。
3. `test`（**8-job `os × name` 矩阵**：`ubuntu-latest` / `macos-latest` × `[coding-agent, durable, chord, other]`）：按需安装 `fd`/`ripgrep`、`npm ci --ignore-scripts`、`npm run build`、`other` 分片额外编译 `packages/env` daemon；Linux 直接调用 `scripts/test-suite.sh "${{ matrix.name }}"`，macOS 则经 `./test.sh scripts/test-suite.sh "${{ matrix.name }}"` 在隔离 home 与深层 `TMPDIR` 中执行，以覆盖 FSEvents、socket 路径上限与时序差异（[E061](../_evidence/render.md#e061)）。`scripts/test-suite.sh` 把 `coding-agent`/`durable`/`chord` 路由到各自 vitest projects，把 `other` 路由到 `npm run test:scripts`、`packages/tui` 与其余所有 vitest projects；根 `npm test` 改为 `node scripts/test-all.mjs`，并行跑根 vitest、`scripts` `node:test` 与 `pi-tui` `node:test`（[E062](../_evidence/render.md#e062)）。`packages/coding-agent` 的 `test` 跑 `vitest --run && vitest --run --config vitest.isolated.config.ts`；全仓 `vitestConfigs` 共 **18** 个；TUI 是限定 glob 的 Node test（例如 [E063](../_evidence/render.md#e063)、[E064](../_evidence/render.md#e064)、[E065](../_evidence/render.md#e065)）。
4. `mcp-conformance`（`ubuntu-latest`）：单独运行 MCP conformance，对 pinned official suite 和仓库 baseline 做回归检查（[E066](../_evidence/render.md#e066)）。这说明协议兼容是独立质量边界，不应被“npm test 已覆盖”概括。

`test.sh` 在执行目标命令（默认为根 `npm test`，也支持传入任意子命令如 `scripts/test-suite.sh`）前构造临时隔离 home/cache/config，清空环境，只保留必要平台变量和 CI 标记，禁止 API key 场景，并在退出时只删除带 ownership marker 的临时目录（[E067](../_evidence/render.md#e067)、[E068](../_evidence/render.md#e068)）。这是**测试脚本的隔离机制**，不是产品运行时的 OS sandbox。

### 3.2 专门工作流的实际检查

- `.github/workflows/env.yml` 只在 durable/env 相关路径变更、对应 push/PR、手动运行时触发（[E069](../_evidence/render.md#e069)）。它在 Linux 跑 build/check/package file-list；多平台 daemon release artifact 测试；五 OS matrix 上跑 Rust fmt、clippy `-D warnings`、cargo test、durable env 测试、pi-env 测试和 Windows SSH 外部测试（[E070](../_evidence/render.md#e070)、[E071](../_evidence/render.md#e071)、[E072](../_evidence/render.md#e072)）。因此这些跨平台和 Rust 检查不在普通 CI 的 Linux `npm test` 里，但在特定路径触发的 workflow 中存在。
- `.github/workflows/nix.yml` 对 Nix/lock/package/model-catalog 相关 PR 路径、tag、workflow_run、schedule 或手动运行触发（[E073](../_evidence/render.md#e073)），执行 `nix flake check --all-systems --no-build`（仅 x86_64-linux）、三系统 `nix build` 和 `pi --version/--help` smoke；tag 成功后 fast-forward `stable`（[E074](../_evidence/render.md#e074)）。
- `.github/workflows/npm-audit.yml` 只按工作日程或手动触发，不是每个 PR 的普通 CI job（[E075](../_evidence/render.md#e075)）。它用 `npm ci --ignore-scripts --no-audit --no-fund`，再运行 production-only audit 和 registry signature verification（[E076](../_evidence/render.md#e076)）。`scripts/npm-audit.mjs` 对 moderate 及以上未接受 advisory 失败；已接受 advisory 必须匹配包名，旧豁免会 warning（[E077](../_evidence/render.md#e077)、[E078](../_evidence/render.md#e078)）。

### 3.3 明确没有从配置中看到的检查

- **没有看到**普通 PR 主 CI 调用 `npm run eval`、`npm run eval:host` 或文档行为 eval。Evals package 需要 `PI_PROVIDER` 和 `PI_MODEL`，`eval` 脚本分别运行 host 与 docs comparison（[E079](../_evidence/render.md#e079)、[E080](../_evidence/render.md#e080)）；主 CI 的命令清单没有它们（[E059](../_evidence/render.md#e059)）。因此不能把行为评估或文档 lift 当作每次合并门禁。
- **没有看到**普通 CI 调用 `.husky/pre-commit`、`check-lockfile-commit.mjs`、Nix build、跨 OS env matrix、release binary smoke 或 npm consumer install；这些分别属于本地 hook、专门 workflow 或 tag workflow。
- **没有看到**普通 CI 对所有发布平台二进制做运行时验证。tag workflow 才在 Ubuntu/macOS/Windows smoke-test 当前平台 binary，并只执行 `--help`、`--version`、codemode smoke（[E081](../_evidence/render.md#e081)）。
- **反例**：`npm test` 运行 workspace 的测试脚本，但 package-level `test` 的存在并不证明每种构建产物、npm tarball、Nix artifact 或外部 provider 都被测试；CI command graph 本身没有这样的保证。
- **审阅推断**：当前质量系统是分层、路径/事件条件化的，不是单一“全仓检查”按钮。专题若只写“可观察和可检查”，遗漏了检查何时触发、哪些检查被分流，会高估质量覆盖。

## 4. 依赖供应链：固定、解析、安装脚本和发布消费端

### 4.1 直接依赖与 lockfile

AGENTS 明确要求所有直接 **registry** 依赖（**含内部 workspace 依赖**）均 exact pin（[E044](../_evidence/render.md#e044)）。代码检查器仅跳过非 registry specifier（`workspace:`/`file:`/`link:`/`portal:`/`git+`/`https:` 等），对含内部包在内的全部 registry 依赖均强制精确 semver，不再豁免内部包（[E082](../_evidence/render.md#e082)、[E083](../_evidence/render.md#e083)）。例如 `packages/coding-agent/package.json` 中的内部 `@earendil-works/pi-*` 与外部 `undici` 等依赖现均精确钉住、无 `^` 范围（[E084](../_evidence/render.md#e084)）；根 `README.md` 的 Supply-chain hardening 小节仍残留“Internal workspace packages remain version-ranged”的旧文，实际以 `AGENTS.md` 与 `check-pinned-deps.mjs` 为准。

`package-lock.json` 为 lockfile v3，registry entries 带 `resolved` 和 `integrity`（[E085](../_evidence/render.md#e085)、[E086](../_evidence/render.md#e086)）。所核查的 CI 及 packed consumer 安装路径都带 `--ignore-scripts`，降低安装时执行第三方 lifecycle 的范围（例如 [E087](../_evidence/render.md#e087)、[`scripts/local-package-install.mjs`](../../scripts/local-package-install.mjs)）。但这不等于源码静态安全或 npm registry 永久不可变。

### 4.2 install-lock 与脚本 allowlist

coding-agent 安装锁从根 lockfile 提取生产依赖，删除 dev/devOptional/extraneous/link 元数据，并验证依赖可解析、exact spec 一致、platform optional entry 存在；带 install script 的包必须在 `allowedInstallScriptPackages` 中（[E088](../_evidence/render.md#e088)、[E052](../_evidence/render.md#e052)）。当前 allowlist 仅保留 **`protobufjs@7.6.6`** 一项（理由：其 postinstall 仅对版本方案不匹配输出告警；早期的 `@google/genai` 与 `esbuild` 条目已移除）；未知 install script 会使生成校验失败（[E089](../_evidence/render.md#e089)、[E090](../_evidence/render.md#e090)）。

### 4.3 发布包的消费端验证

`scripts/check-package-install.mjs` 产 artifact set 后逐包建隔离消费者：`package-artifacts.mjs` 的 `produceArtifactSet()` 真实 `npm pack` 全部公开发布包，`local-package-install.mjs` 的 `installConsumer()` 在临时目录生成只以该包为 direct dependency、用 `file:` 指向本地 tarball 的 `package.json`，再跑 `npm install --omit=dev`（[`scripts/check-package-install.mjs`](../../scripts/check-package-install.mjs)、[`scripts/local-package-install.mjs`](../../scripts/local-package-install.mjs)）。随后 `coding-agent-smoke.mjs` 以外部第三方视角验证 SDK exports、CLI version 与隐藏 subpath（[`scripts/coding-agent-smoke.mjs`](../../scripts/coding-agent-smoke.mjs)）。

> 该脚本此前名为 `coding-agent-consumer.mjs`，且曾断言 `pi-client`/`pi-protocol`/`pi-server` 不出现在安装树、coding-agent 发布包中不含 `dist/client` 与 `dist/experimental`。v1.2.0 删除了这三个包与那些 dev-only 目录，断言失去对象；脚本拆为上述四个模块，隔离粒度从"一个消费者装全部包"改为"每包一个消费者"。

这项验证在 release script 本地流程中执行（[E091](../_evidence/render.md#e091)），在 tag 的 `publish-npm` job 中也执行（[E092](../_evidence/render.md#e092)），但不在普通 PR 的主 CI 步骤中出现（[E093](../_evidence/render.md#e093)）。

## 5. 发布前、发布中与发布后

### 5.1 发布前合同和实际脚本

发布技能文档宣称 lockstep versioning：所有 package 同版本，patch 用于 fixes/additions，minor 用于 breaking changes，不做 major（注：历史实证如 `packages/chord` 在 v1.9.1 patch 版本仍出现过 Breaking，版本号不能作为“无 Breaking”的强担保）；先问 changelog `/cl` 审计，再做 repo 外 local smoke、release script、tag CI，以及 `pi-roam-release`/`publish-pi-roam` 发布（Mac 应用与 Pi Roam CLI 由 `env-daemons.yml` 带 `stamp` 直接从发布 commit 构建 `pi-env` daemon，不再从 npm 搬运 pin）（**文档宣称**：[E094](../_evidence/render.md#e094)）。local smoke 的目标是 Node/Bun 包和 binary 在 repo 外启动、列模型、interactive 启动并完成真实 prompt（**文档宣称**：[E095](../_evidence/render.md#e095)）。

`release.mjs` 先校验 npm >= 11（避免 npm 10 丢失原生包 `libc` 字段）并自动拒绝 dirty worktree，逐个查询公开 workspace 包是否已在 npm 注册，刷新 Nix catalog pin，bump/sync 版本，刷新 lockfile 并 `npm ci --ignore-scripts`，更新 changelog，生成模型/安装锁，然后执行 check、offline build、`./test.sh`（支持 `PI_RELEASE_SKIP_TESTS=1` 在用户批准下跳过，但 check 与安装校验仍强制执行）和 packed consumer check（[E096](../_evidence/render.md#e096)）。随后它 stage/commit/tag，添加下一周期 `[Unreleased]`，再 push main 和 tag（[E097](../_evidence/render.md#e097)）。

这里有一个重要质量边界：release script 的注释和技能文档写“跑 checks and tests”，但实际还依赖可用的 npm、模型数据、构建工具、凭据/网络和 git push；代码没有在 tag 前验证 GitHub Actions 全部成功，此流程不通过改写 tag 修复 Nix pin，按规则应发下一版本（Nix 文档明确说 tag pin 固定：[E098](../_evidence/render.md#e098)、[E099](../_evidence/render.md#e099)）。

### 5.2 Tag 发布管线实际执行

`build-binaries.yml` 由 `v*` tag 或手动 recovery dispatch 触发；手动参数允许指定 `tag` 和可选 `source_ref`，注释明确 recovery 用途（[E100](../_evidence/render.md#e100)）。它从 source archive 构建六平台 binary，生成 release notes/install lock 资产和 SHA256SUMS（[E101](../_evidence/render.md#e101)），多平台 smoke 后创建 draft GitHub Release，并校验资产集合与 SHA256（[E102](../_evidence/render.md#e102)）；并行/后续还包含 `pi-roam-release`（测并保留 tarball）与 `publish-pi-roam`（发布 `@earendil-works/pi-roam`）。

`publish-npm` 需 draft stage 和所有 env daemon 成功，使用 `npm-publish` environment 的 OIDC `id-token` 权限；CI 安装依赖、build/check/test、pack consumer，然后调用 `node scripts/publish.mjs`（[E103](../_evidence/render.md#e103)）。`publish.mjs` 要求 public workspace lockstep version，先检查每个 package 是否已发布、对每个做 `npm pack --dry-run --ignore-scripts`，已发布版本跳过，未发布版本用 `npm publish --access public --provenance --ignore-scripts`，所以发布 helper 对重复执行具有逐包幂等性（[E104](../_evidence/render.md#e104)）。

发布公告 job 在 npm publish 成功后，逐个通过 npm registry API 验证精确版本、tarball HEAD 和 `dist.integrity`，最长重试 10 分钟（[E105](../_evidence/render.md#e105)）。它还验证 installer package/lock 版本与 coding-agent 一致，再用 R2 immutable release records 和条件写入 latest pointer，防止旧版本覆盖新版本（[E106](../_evidence/render.md#e106)、[E107](../_evidence/render.md#e107)）。最后才把 GitHub draft release 改为公开（[E108](../_evidence/render.md#e108)）。

### 5.3 失败恢复与反例

- **draft release failure**：cleanup job 使用 `always()`；只要 stage、npm、announcement 或 public release 任一失败，且 draft stage 没被 skip，就删除仍为 draft 的 GitHub Release（[E109](../_evidence/render.md#e109)）。这避免留下半发布的 draft，但不撤销已经成功发布到 npm 或 R2 的 immutable objects。
- **npm/announcement failure**：技能文档要求检查失败 job，重跑失败 job/workflow；不得对同一版本再次运行 `release:patch/minor`。理由由代码支持：publish helper 对已存在版本跳过，announcement 的 release records 和 latest pointer 有幂等/条件写入（**文档宣称 + 代码支持**：[E110](../_evidence/render.md#e110)、[E111](../_evidence/render.md#e111)、[E112](../_evidence/render.md#e112)）。
- **Nix failure**：tag 的 stable fast-forward 依赖 build 成功；失败时 `update-stable` 不会成功，stable 继续指向旧 release。代码没有删除或重写 tag 的回滚步骤，技能文档要求下一版本修复（[E113](../_evidence/render.md#e113)、[E114](../_evidence/render.md#e114)）。
- **public GitHub release 已存在**：stage job 明确拒绝修改非-draft release；这保护公开资产不可变，但也意味着 recovery 必须选择正确 `source_ref`/重跑具体 job，不能简单重新 stage 同一公开 release（[E115](../_evidence/render.md#e115)）。
- **审阅推断**：发布恢复是“重试幂等步骤 + 条件指针更新 + 保持旧 stable”，不是全局 rollback。仓库没有证据表明 npm 包、R2 immutable records、GitHub tag 或已执行外部副作用可以被完整回滚；把“恢复”写成 rollback 会越过代码边界。

## 6. 独立模型目录数据发布链

模型目录不是 npm 代码发布的同一条链。`publish-model-catalog.yml` 既由 CI 成功后的 `workflow_run`、工作日 schedule、相关 PR 路径和手动 dispatch 触发，又把 generate/validate artifact 与 production publish 分成两个 job；manual publish 必须显式 `inputs.publish=true`（[E116](../_evidence/render.md#e116)、[E117](../_evidence/render.md#e117)）。

生成 job 做 `npm ci --ignore-scripts`、生成 JSON、`check:model-catalog`、**`check:model-catalog-compat`（本基线 新增，用最新 release 的 pi-ai 对目录跑 tsc）** 并上传 artifact（[E118](../_evidence/render.md#e118)）。发布脚本拒绝缺少 anthropic/openai/openrouter、provider shard 不一致、重复 model identity、chat projection 不一致或 chat model 数少于 500；以 full catalog SHA-256 作为 revision（[E119](../_evidence/render.md#e119)）。它先上传 revision immutable objects，最后上传 no-store index；已有相同 revision 时不上传，失败不会伪装为成功（[E120](../_evidence/render.md#e120)）。

- **重要边界**：生产模型目录发布操作不由普通 `npm run check` 或 `npm test` 触发；其发布是 workflow/schedule/manual 条件化的数据供应链。这不表示发布脚本没有单元测试。
- **审阅推断**：若理念专题只讨论代码扩展和 release tag，会漏掉“代码发布后由独立数据目录改变运行时可见模型”的交付面；它至少应记录 source commit、revision、最低客户端版本和 provider/model-count 校验。

## 7. 对现有理念专题的具体遗漏清单

以下是由上面一手证据支持的、可操作的遗漏，不是对作者意图的推断：

1. **需求准入机制**：已有专题谈人的理解责任，但没有记录 issue/PR 默认 auto-close、`lgtmi/lgtm` capability、批准文件和 gate 的事件触发边界（[E027](../_evidence/render.md#e027)、[E030](../_evidence/render.md#e030)、[E034](../_evidence/render.md#e034)）。
2. **实施规则可执行化**：已有专题谈 core minimal，却没有把 `check` 拆为 **14 步并行 `scripts/check.mjs`**（10 步根检查含模型类型比较、Biome、直接依赖 pin、TS 7.1 API runtime import、TS 相对导入、entry graph、install lock、增量根 TS、增量样例 `examples/tsconfig.json`、browser smoke + 4 步 `apps/roam` 检查），也没有记录 `scripts/git-hooks.mjs` 管理的 3 步 pre-commit 与 lockfile gate 的人工豁免（[E045](../_evidence/render.md#e045)、[E055](../_evidence/render.md#e055)、[E121](../_evidence/render.md#e121)）。
3. **CI 覆盖矩阵**：不能用“CI 通过”替代“所有质量面通过”。主 CI 现含 `ubuntu-latest` 的 `build-check`、`pi-roam-checks`（Node 26）、`pi-roam-register-floor`（`26.15.1`）、8-job `os × name`（`ubuntu-latest`/`macos-latest` × 4 套件）`test` 矩阵以及独立 `mcp-conformance`；env 多平台、Nix、npm audit、binary/consumer smoke、真实模型行为 eval 由不同触发器分流。没有看到普通 CI 调用 `npm run eval`、`eval:host` 或 `eval:docs`；但 `packages/evals` 自身的普通 `test` 脚本仍会随 `other` 分片运行（[E122](../_evidence/render.md#e122)、[E062](../_evidence/render.md#e062)、[E080](../_evidence/render.md#e080)、[E079](../_evidence/render.md#e079)）。
4. **供应链质量边界**：含内部 workspace 包在内的直接 registry 依赖 exact pin、lockfile integrity、ignore-scripts、`install-script` allowlist（当前仅 `protobufjs@7.6.6`）和 production consumer install 是不同控制，任一不能代替其他；`PI_ALLOW_LOCKFILE_CHANGE` 是明确的人工豁免面（[E123](../_evidence/render.md#e123)、[E089](../_evidence/render.md#e089)、[E090](../_evidence/render.md#e090)、[E084](../_evidence/render.md#e084)）。
5. **发布后闭环**：现有专题若只写 release 是 tag→CI，会漏 npm 精确可用性重试、R2 latest 条件更新、GitHub draft publication、Nix stable fast-forward、draft cleanup 及“不可完整 rollback”的反例（[E103](../_evidence/render.md#e103)、[E124](../_evidence/render.md#e124)、[E125](../_evidence/render.md#e125)）。
6. **代码之外的数据交付**：模型目录有独立 revision、schema/minimum client/provider/count 校验和发布窗口，不应被代码版本发布的叙述吞并（[E119](../_evidence/render.md#e119)、[E126](../_evidence/render.md#e126)）。

## 8. 结论：可复核的 SDLC 画像

- **需求/贡献准入**：文档定义质量和维护者批准门槛，GitHub Actions 在 issue opened / PR opened / maintainer comment 等事件上自动关闭、放行或写入批准名单；这不是技术需求验收器。
- **实施**：核心最小是文档层范围纪律；可机器验证的实现合同集中在 `npm run check`、lock/install 检查、TypeScript 和图约束，仍有人工解释责任和显式豁免。
- **测试/CI**：主链是 `ubuntu-latest` 的 `build-check` + `pi-roam-checks`/`pi-roam-register-floor` + 8-job `os × name`（Linux/macOS × 4 套件）`test` 矩阵 + 独立 `mcp-conformance`；Rust/env、多平台 Nix、audit、发布消费端、binary 和 evals 各自有独立触发条件。必须报告“实际跑了什么”和“未从配置看到什么”，不能把所有 workflow 的能力合并成每次 PR 都执行。
- **供应链**：registry lockfile integrity、exact direct pin、无脚本安装、install-script allowlist、production consumer install、npm audit/signature 是互补控制；它们都保留人工/时序/registry 风险边界。
- **发布/恢复**：发布技能要求先做 repo 外 local smoke；release 脚本自动执行 check、offline build、test 和 packed consumer。tag 后 CI 分阶段生成资产、跨平台 smoke、npm OIDC publish、npm availability verification、R2 announcement、GitHub release publication；失败恢复依靠重跑幂等 job、条件写指针、保留旧 stable 和删除 draft，不是全局回滚。
- **对理念的补充**：Pi 的“可控、可观察、可扩展”在研发流程中还意味着准入资格、可执行门禁、分流触发器、供应链证据和发布后状态指针；这些是当前仓库可见的机制事实，不能简化为没有证据的作者动机。

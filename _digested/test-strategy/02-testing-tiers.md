# 02 — 五级测试金字塔、CI 矩阵与执行路由

> **源码锚点**：
> - 根配置与门禁脚本：`package.json`、`vitest.base.ts`、`scripts/check.mjs`、`scripts/test-all.mjs`、`scripts/test-suite.sh`
> - CI 工作流：`.github/workflows/ci.yml`、`.github/workflows/npm-audit.yml`、`.github/workflows/env.yml`、`.github/workflows/pi-roam-mac-release.yml`
> - 应用层测试车道：`apps/p2/package.json`、`apps/roam/package.json`、`apps/roam/docs/testing.md`
> - 规范约束：`AGENTS.md`（Commands & Code Quality）

---

## 一、五级测试金字塔全景

在 `pi-mono` 中，不同类型的代码变更对应不同层级的验证成本。核心包（`packages/*`）的测试体系按反馈速度与成本分为五级金字塔；根 `npm run check` 的 **14 步并行管线**已纳入 `apps/roam`，而 `apps/p2` 与各应用测试套件、安全审计分别在独立车道运行：

![Pi-mono 五级测试金字塔、14 步并行 check 门禁与 CI 矩阵](figures/02-testing-pyramid-and-gates.svg)

```
                ▲
               / \
              /   \     Tier 5: 真实 E2E 与独立 Evals（默认休眠，按需/环境变量激活）
             / T5  \
            /───────\   Tier 4: 独立二进制 SSE 冒烟与 tmux 交互验收（发布期产物）
           /   T4    \
          /───────────\ Tier 3: Harness + Faux 状态机与 Durable 恢复测试（零 Token）
         /     T3      \
        /───────────────\ Tier 2: 纯逻辑单测与 TUI 无头网格测试（Vitest / node:test）
       /       T2        \
      /───────────────────\ Tier 1: 14 步并行静态类型与工程守卫门禁（scripts/check.mjs）
     /         T1          \
    ─────────────────────────
    独立车道（根 test.sh 之外）: apps/p2 | apps/roam 测试（含浏览器与 27 份变异测试）| 每日 npm-audit.yml
```

---

## 二、逐级深度解剖

### Tier 1: 14 步并行静态类型与工程守卫门禁（`npm run check`）

- **核心命令**：`npm run check`（调用 `node scripts/check.mjs`，并行运行 14 步，覆盖 `packages/*` 与 `apps/roam`，使用 `typescript 7.1.1-rc` 与 `node_modules/.cache/check` 增量缓存；`npm run check:all` 对齐 CI 全量 Biome）
- **实际并行执行的 14 步守卫（10 步根检查 + 4 步 `roam` 检查）**：
  1. `biome`：`scripts/biome-check.mjs --write`（本地 `--changed` 对比 `origin/main`；CI 与 `--all` 全量）；
  2. `model type comparisons`：`scripts/check-model-type-comparison.mjs`（纯文本快速检查，替代已删除的 Grit 插件）；
  3. `pinned deps`：`scripts/check-pinned-deps.mjs`（直接外部依赖与工作区内部依赖精确锁定版本）；
  4. `runtime deps`：`scripts/check-runtime-deps.mjs`（TypeScript AST 幽灵依赖防御）；
  5. `ts imports`：`scripts/check-ts-relative-imports.mjs`（相对导入扩展名与规范）；
  6. `entry graphs`：`scripts/check-entry-graphs.mjs`（5 个包、12 条声明入口图预算，含 `durable` → `./images/fit` 预算 **103**）；
  7. `coding-agent install lock`：`scripts/generate-coding-agent-install-lock.mjs --check`（allowlist 仅 `protobufjs@7.6.6`）；
  8. `tsc`：`tsc --noEmit --incremental`（仅允许可擦除语法且严禁 `any`）；
  9. `tsc coding-agent examples`：`tsc --noEmit -p packages/coding-agent/examples/tsconfig.json --incremental`；
  10. `browser smoke`：`scripts/check-browser-smoke.mjs`（esbuild 浏览器打包冒烟）；
  11. `roam biome`：`apps/roam` Biome 检查；
  12. `roam tsc`：`apps/roam` TypeScript 增量检查；
  13. `roam machine paths`：`apps/roam/scripts/check-machine-paths.ts`；
  14. `roam mutation paths`：`apps/roam/test/mutation-paths.test.ts`（锁死全部 27 份 `mutations.ts` 规则目标行）。

- **链外安全与发布门禁（不在 `npm run check` 内）**：
  - **每日依赖漏洞与签名审计（`.github/workflows/npm-audit.yml`）**：`scripts/npm-audit.mjs` **不在 `npm run check` 链内**，而是由定时任务（`cron: '37 7 * * *'`）与手动触发运行，先执行 `npm ci --ignore-scripts --no-audit --no-fund`，再跑 `node scripts/npm-audit.mjs`（失败按显式理由表豁免，修复后告警移除）与 `npm audit signatures --omit=dev`；
  - **已发布变更日志不可变守卫**：`npm run check:released-changelogs` 在 `.github/workflows/ci.yml` 的 `build-check` job 中于 `npm run check` 之后执行，与最新 release tag 比对，阻止修改已发布版本区块；
  - **消费者真实打包冒烟**：`npm run check:package-install` 在发布流水线执行，逐包安装 `.tgz` 验证导出与 CLI。

- **纪律**：任何代码提交前必须跑完整 `npm run check`（不得截断输出）并清零所有 error、warning 与 info；绝不用 `npm run build` 替代 `npm run check` 做类型检查或 Lint。

### Tier 2: 纯逻辑单测、组件网格与 `npm run build` 前置条件

- **测试引擎分轨（12 个子包，18 份 Vitest 配置）**：
  - **11 个核心与支撑包（Vitest）**：`agent`、`ai`、`chord`（含 `vitest.isolated.config.ts`）、`codemode`、`coding-agent`（`test` 脚本先跑 `vitest --run` 再跑 `vitest.isolated.config.ts`）、`durable`（5 份含 `vitest.isolated.config.ts`）、`env`、`evals`（2 份）、`mcp`、`schema`、`telemetry`。根 `npm test` 改为 `node scripts/test-all.mjs`，并行执行根 vitest、`scripts` `node:test` 与 `pi-tui` `node:test`；
  - **终端界面（`packages/tui`）**：**独占采用 Node.js 原生 `node:test` 引擎**（`node --test test/specific.test.ts`），规避 Vitest Worker 沙箱拦截底层 `process.stdout` 与 TTY 信号（`SIGWINCH`），**51** 份单测毫秒级完成。
- **何时必须先跑 `npm run build`**：
  多数单测通过 `conditions: ["source"]` 从源码直跑，但 **`packages/chord` 与 `packages/durable` 的完整套件需要先执行 `npm run build`**：
  - `packages/chord` 中拉起独立 Node 子进程或调用 esbuild 打包的测试会从 `dist/` 解析 workspace 包；
  - `packages/durable` 导入了 `@earendil-works/pi-ai` 的 `utils/*`（该导出无 `source` 条件），且其 `test:workers`（Cloudflare `workerd`）与各类基准脚本依赖构建输出。
  - 另注：源码检出不含预编译的 `pi-env` daemon 二进制，运行 `packages/env` 测试或 `apps/p2` / `apps/roam` 本地终端与 `@` 文件补全测试前，需先执行 `npm --prefix packages/env run build:daemon`（Cargo）。

### Tier 3: Harness + Faux 状态机与 Durable 恢复测试

- **核心载体**：`packages/coding-agent/test/suite/harness.ts`（驱动 `AgentSession`）与 `packages/durable/test/`（**118** 份持久化、恢复与 5 后端一致性测试）。
- **验证范围**：多轮 `tool_call` 循环、扩展钩子拦截、流式 partial tool-call 参数、会话压缩与分叉、崩溃重启 reconcile、可挂起工具（`ToolPark`）与信号/门控恢复。
- **铁律**：全部由 `packages/ai/src/providers/faux.ts`（736 行）驱动，**消耗 0 Token，不发外部模型请求**。

### Tier 4: 独立二进制冒烟与受控终端录制

- **核心载体**：
  - `scripts/smoke-test-codemode-binary.mjs`：起本地随机端口 HTTP 服务吐出 OpenAI 兼容 SSE 流，端到端验证独立二进制的 QuickJS Worker 沙箱执行；
  - `.pi/skills/interactive-testing.md`：在 `/tmp` 目录用 `tmux` 启动 `80x24` 无头终端，分别验收 Node 与 Bun 发布二进制，提交真实 prompt 并等待回复渲染收官；
  - `.github/workflows/pi-roam-mac-release.yml`（以及 `pi-roam-windows-{build,ci,release,verify}.yml`）：针对原生桌面应用运行签名/公证验证、`smoke-app.sh` 实机冒烟与包体内容预算 diff。

### Tier 5: 真实 E2E 与独立模型评测

- **核心载体**：`packages/ai/test/*-e2e.test.ts`、`packages/agent/test/e2e.test.ts` 与私有评测包 `packages/evals/`（`vitest-evals` 三 project：`docs`/`host`/`audit`）。
- **触发机制**：默认休眠，`./test.sh` 因 `env -i` 抹除 API Key 绝不激活真实 E2E；`packages/evals` 常规 CI 仅执行确定性的 `vitest.test.config.ts` 自举单测，真实模型评测仅在显式提供 `PI_PROVIDER`/`PI_MODEL` 与凭据时按需运行。

---

## 三、CI 编排架构与 8-Job 并行矩阵

`.github/workflows/ci.yml` 在每次 `push`（`main` / `v*.*.*` tag）与 `pull_request` 时并行调度三组核心任务：

| Job | Runner | 执行命令与核心职责 |
|---|---|---|
| `build-check` | `ubuntu-latest` | `npm ci --ignore-scripts` → `npm run build` → 打包 `preview-packages` → `npm run check`（14 步并行）→ 拉取最新 tag 跑 `npm run check:released-changelogs` |
| `pi-roam-checks` / `pi-roam-register-floor` | `ubuntu-latest` | 新增 `apps/roam` 专项检查（Node 26 与 `engines.node` 下限 `26.15.1` 注册钩子验证）；push 并发组按 `github.sha` 隔离且不取消 |
| `test`（**8 jobs**） | `ubuntu-latest` × 4 + `macos-latest` × 4 | 矩阵维度 `os: [ubuntu-latest, macos-latest] × name: [coding-agent, durable, chord, other]`（`fail-fast: false`）：<br>- 除 `durable`/`chord` 外按 OS 安装 `fd` 与 `ripgrep`；<br>- 均执行 `npm ci --ignore-scripts` + `npm run build`；`other` 档位额外编译 `packages/env` daemon；<br>- **Linux** 运行 `scripts/test-suite.sh "${{ matrix.name }}"`；<br>- **macOS** 运行 `./test.sh scripts/test-suite.sh "${{ matrix.name }}"`（通过 `test.sh` 启用隔离 home 与深层 `TMPDIR`，暴露 FSEvents、Unix socket 路径长度上限与时序差异） |
| `mcp-conformance` | `ubuntu-latest` | `npm ci --ignore-scripts` → `npm run test:mcp-conformance`（从源码驱动 MCP 客户端跑 4 个协议版本并与 `baseline.json` 比对） |

其中 `scripts/test-suite.sh` 负责四档套件拆分：
- `coding-agent` / `durable` / `chord`：分别执行 `npm run test --workspace "packages/$suite"`（将最慢的三大套件并行摊平）；
- `other`：动态遍历 `packages/*/` 排除上述三包，先跑 `npm run test:scripts`，再执行其余所有工作区的 `npm run test --if-present`——**未来新增子包无需修改 workflow 即自动纳入 CI**。

除此之外，仓库另有专项测试工作流：
- `.github/workflows/env.yml`（路径触发 `packages/env/**` 与 `packages/durable/src/{env,tools}/**`）：包含 `daemons`（调用 `env-daemons.yml` 做 8 目标交叉编译）、`check`（含 `npm pack --dry-run --json` 校验 8 个二进制清单）、`release-daemons`（6 种 OS runner 实测打包产物，含 `windows-11-arm` 与 Rosetta `darwin-x64`）以及 `tests`（5 OS 矩阵，含 Cargo `fmt`/`clippy`/`test` 与 Windows OpenSSH cmd/PowerShell 双壳测试）；
- `.github/workflows/npm-audit.yml`：每日定时漏洞与签名审计；
- `.github/workflows/pi-roam-mac-release.yml`、`.github/workflows/pi-roam-release.yml`、`.github/workflows/pi-roam-windows-{build,ci,release,verify}.yml` 与 `.github/workflows/p2-mac-nightly.yml`：原生桌面壳与 Pi Roam 发布流水线。

---

## 四、测试车道分工：`apps/p2` 与 `apps/roam`

根目录 `./test.sh` **仅跑 `packages/*`**；而根 `npm run check` 已直接纳入 `apps/roam` 的 4 步检查（`apps/p2` 仍需手动运行）：

| 应用 | 检查命令 | 测试命令与特殊依赖 | 核心特色 |
|---|---|---|---|
| **`apps/p2`** | `cd apps/p2 && npm run check`（Biome + `tsc --noEmit`；已从 `.husky/pre-commit` 移除自动触发） | `cd apps/p2 && npm test` | TUI 测试需 Node 26；浏览器测试需 `CHROMIUM_BIN`；本地 `@` 文件补全测试需先编 `packages/env` daemon |
| **`apps/roam`** | 根 `npm run check` 已含 4 步 `roam` 检查；亦可 `cd apps/roam && npm run check` / `npm run check:doc-imports` | `cd apps/roam && npm test -- <files>`（Node **`>=26.15.1`**，必须经 runner 运行） | 浏览器测试 `PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<path>`（共享 `PI_ROAM_FACET_CACHE`）；`PI_ROAM_LOCAL_PI_ENV=1` 走 daemon 复测；**27** 份 `mutations.ts` 变异检查（`roam mutation paths` 在根 check 锁死目标行） |

---

## 五、开发者与 AI 的执行路由表

在日常研发中，Coding Agent 必须严格按变更面路由命令，避免触发高危或冗余操作：

| 变更类型 | 规范测试命令 | 严格禁止的行为 |
|---|---|---|
| **修改任意 `packages/*` TS 代码** | `npm run check`（完整输出，不截断） | 禁止未修完类型/告警前提交；禁止用 `npm run build` 代替 `check` |
| **全量非 E2E 回归测试（`packages/*`）** | `./test.sh`（需先 `npm run build` 以覆盖 Chord/Durable 完整套件） | **严禁直接跑全量 `vitest`**（存在凭据环境变量时会误触发付费 E2E）；未经要求不跑 `npm test` |
| **只跑单个 CI 分片（带隔离）** | `./test.sh scripts/test-suite.sh <coding-agent\|durable\|chord\|other>` | 禁止手改 workflow 临时过滤 |
| **调试单个 Vitest 用例** | `node "$(git rev-parse --show-toplevel)/node_modules/vitest/dist/cli.js" --run test/specific.test.ts`（包目录下） | 禁止使用全局安装的 `vitest` |
| **调试 `packages/tui` 单测** | `node --test test/specific.test.ts`（`packages/tui` 目录下） | 禁止在 `packages/tui` 下跑 Vitest |
| **修改 `apps/p2` / `apps/roam`** | `apps/roam` 已在根 `npm run check` 覆盖；`apps/p2` 手动跑 `cd apps/p2 && npm run check`；测试进各自目录跑 `npm test -- <files>` | 禁止在 `apps/roam` 绕过 runner 直接跑 `node --test <file>` |
| **发布包与独立产物冒烟** | `npm run check:package-install` + 按 `.pi/skills/interactive-testing.md` 用 tmux 实测 Node/Bun 产物 | 禁止仅凭进程能启动即判定冒烟通过 |

---

## 六、架构启示

1. **分轨与并行让速度与安全兼得**：
   静态 14 步并行门禁数秒完成，`scripts/test-all.mjs` 并行调度 Vitest 与 `node:test`，CI 用 8-job 矩阵把耗时大户拆开并在 macOS 上保留 `./test.sh` 隔离壳，兼顾高频本地迭代与跨平台真实性。
2. **测试引擎按物理特性选型，不强行统一**：
   核心包用 Vitest，底层 TTY（`packages/tui`）与应用层（`apps/p2`/`apps/roam`）用原生 `node:test`，独立打包产物用本地 SSE 桩 + `tmux`，变异检测与浏览器测试按需开启。

---

## 版本史

<!-- archive -->
- `v1.0.1` 删除 `npm-shrinkwrap.json`，安装锁定与生命周期脚本审核由 `packages/coding-agent/install-lock/` 与 `check:install-lock:coding-agent` 承接。
- `v1.5.0` 在根 `npm run check` 中加入 `tsc --noEmit -p packages/coding-agent/examples/tsconfig.json`，门禁由 8 步增至 9 步。
- `v1.9`–`v1.10` 周期中，`ci.yml` 的 `test` job 从 4 档 Linux 矩阵扩展为 `ubuntu-latest`/`macos-latest × coding-agent`/`durable`/`chord`/`other` 共 8 个并行 job，引入 `scripts/test-suite.sh` 与 `test.sh` 命令参数化。
- `v1.11.0` `npm run check` 改为 **14 步并行 `scripts/check.mjs`**（纳入 `apps/roam`、`check-model-type-comparison.mjs` 替代 Grit 插件、`typescript 7.1.1-rc`）；`npm test` 改为 `scripts/test-all.mjs`；`scripts/git-hooks.mjs` 取代 `husky`；`ci.yml` 新增 `pi-roam-checks` 与 `pi-roam-register-floor`（`node: 26.15.1`）；`test.sh` 检查 `rg`/`fd` 并默认开启每轮临时目录隔离的 `NODE_COMPILE_CACHE`。
<!-- /archive -->

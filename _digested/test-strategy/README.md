# test-strategy/ — Pi-mono 官方测试策略与工程纪律的消化层

> **当前基线**：`v1.10.0`（commit `23b38e60d`）。全目录 11 篇专题文档与 5 张架构图已与当前源码、`package.json`、`test.sh`、CI workflows 及 `apps/p2` / `apps/p4` 测试车道逐项核对。本目录是 `_digested/` 下对 **Pi-mono 官方测试体系与工程纪律** 的全景解剖层，全面覆盖其测试宪法、分层架构、仿真内核、持久化验证、应用层车道与端到端发布门禁。

---

## 一、这是什么

Pi-mono 是一个以极简、高执行速度与强嵌入性著称的 AI Coding Agent 平台。与大量依赖手测或直连外部大模型的 Agent 项目不同，Pi-mono 的测试体系按工业级编译器和运行时的标准组织：

- **零真实模型依赖（Zero Paid Tokens / Zero LLM API）**：日常 CI、单测与集成测试 100% 离线运行，严禁直连外部模型；
- **进程级环境隔离（Process Environment Isolation）**：通过 `test.sh` 以 `env -i` 清零宿主机环境变量并重定向临时 `HOME`/`TMPDIR`/`XDG_*` 目录，阻断凭据与本机配置泄漏、退出时校验标记自毁（明确说明：它是环境隔离包装器，**不是 OS 内核级物理沙箱**，不限制被测进程的文件系统读写权限）；
- **多引擎分轨驱动（Engine-Specialized Routing）**：Vitest 负责核心包单测与多后端一致性套件、Node.js 原生 `node:test` 负责 `packages/tui` 与 `apps/p2`/`apps/p4`、`tmux` 与本地微型 SSE 服务负责独立二进制端到端冒烟；
- **确定性状态机测试内核（Deterministic Faux Engine）**：内置 736 行的官方 Faux Provider 与 280 行的会话 Harness，支持流式 partial tool-call 参数与 deferred 响应仿真，毫秒级驱动完整 Agent Loop。

本目录回答一个核心问题：**Pi-mono 自身是如何系统性组织测试的——它的测试宪法、分层架构、伪装机制、TUI 断言、应用层车道与发布门禁是什么？**

---

## 二、规模与测试资产基线（硬事实，`v1.10.0` 实测口径）

| 资产维度 | 物理事实与分布 |
|---|---|
| **环境隔离与分发脚本** | 根目录 `test.sh`（89 行，`env -i` 环境隔离，支持参数化命令如 `./test.sh scripts/test-suite.sh <suite>`，默认跑 `npm test`）、`scripts/test-suite.sh`（CI 四档分发：`coding-agent`/`durable`/`chord`/`other`）、`pi-test.sh`（85 行，`--no-env` 显式抹除 61 个模型与云凭据变量）、`pi-test.bat`/`pi-test.ps1`（Windows 宿主支持） |
| **Vitest 配置文件** | **15** 份 Vitest 配置（1 份根基础配置 `vitest.base.ts` + 14 份包级配置：`agent` / `ai` / `chord` / `codemode` / `coding-agent` / `durable` 4 份 [`vitest.config.ts`、`vitest.store.config.ts`、`vitest.benchmark.config.ts`、`test-workers/vitest.config.ts`] / `env` / `evals` 2 份 [`vitest.evals.config.ts`、`vitest.test.config.ts`] / `mcp` / `schema`）。`telemetry` 复用根默认配置，`tui` 独占 `node:test` |
| **子包与测试分布** | 覆盖全部 **12** 个子包（`packages/` 12 个目录：`agent` / `ai` / `chord` / `codemode` / `coding-agent` / `durable` / `env` / `evals` / `mcp` / `schema` / `telemetry` / `tui`）；其中 `packages/durable/test/` 含 **109** 份 `.test.ts` 文件、`packages/chord/test/` 含 320 份、`packages/coding-agent/test/` 含 385 份、`packages/ai/test/` 含 207 份 |
| **应用层独立测试车道** | 在根 `npm run check` 与根 `test.sh` 之外独立运行：`apps/p2` 自带 `npm run check` 与 `npm test`（`node --test`，TUI 需 Node 26，浏览器测试需 `CHROMIUM_BIN`）；`apps/p4` 自带 `npm run check`、`npm run check:doc-imports`、`npm test`（Node >=26.3.1 `node:test`、headless Chromium 浏览器测试 `P4_BROWSER_TESTS=1`、`P4_LOCAL_PI_ENV=1` daemon 复测，及 **24** 份 `mutations.ts` 变异检查）；原生壳配套 `.github/workflows/p4-mac.yml` 与 `.github/workflows/p2-mac-nightly.yml` |
| **CI 并行矩阵** | `.github/workflows/ci.yml` 包含 `build-check`、`test`（`os: [ubuntu-latest, macos-latest] × name: [coding-agent, durable, chord, other]` 共 **8** 个并行 job；macOS 统一经 `./test.sh scripts/test-suite.sh <suite>` 执行）与 `mcp-conformance`；跨 OS 执行环境测试另由 `.github/workflows/env.yml`（5 OS 矩阵 + 6 OS `release-daemons`）独立驱动 |
| **虚拟模型内核** | `packages/ai/src/providers/faux.ts`（**736** 行，提供剧本化 `FauxResponseStep`、`ToolCallArgumentsStream` 流式 partial tool-call 参数、prompt cache 估算与 deferred 响应仿真） |
| **Agent 状态机驱动** | `packages/coding-agent/test/suite/harness.ts`（280 行）与 `packages/coding-agent/test/test-harness.ts`（全生命周期 `AgentSession` 模拟器） |
| **TUI 独立测试车道** | `packages/tui/test/`（50 份测试文件，**脱离 Vitest，独占采用 Node.js 原生 `node:test` 引擎** + `@xterm/headless` `VirtualTerminal`） |
| **二进制与冒烟资产** | `scripts/smoke-test-codemode-binary.mjs`（178 行，本地微型 SSE 流服务器）+ `.pi/skills/interactive-testing.md`（tmux `80x24` 无头终端验收） |
| **模型能力评测车道** | `packages/evals/`（私有独立评测包，`vitest-evals` 三 project：`docs`/`host`/`audit`，含 `without_docs`/`with_docs` Docker 配对对比、`codemode-tools.eval.ts` 与 `documentation-audit.eval.ts`） |
| **协议合规证据锁** | `packages/coding-agent/test/mcp-conformance/`（运行官方 `@modelcontextprotocol/conformance@0.2.0-alpha.11`，覆盖 **4** 个协议版本 `2025-03-26` / `2025-06-18` / `2025-11-25` / `2026-07-28`，以 `baseline.json` 强锁防退化） |
| **供应链与工程守卫** | `npm run check` 九步串行门禁（含 `scripts/check-runtime-deps.mjs` AST 幽灵依赖审计、`scripts/check-entry-graphs.mjs` 5 包 / 12 条声明入口图预算、`scripts/generate-coding-agent-install-lock.mjs --check` 安装锁 allowlist 仅 `protobufjs@7.6.6`、`tsc --noEmit -p packages/coding-agent/examples/tsconfig.json` 等）；链外另有每日定时 `.github/workflows/npm-audit.yml`、`npm run check:released-changelogs` 与 `scripts/check-package-install.mjs` 逐包隔离消费验证 |
| **存储通用一致性** | `packages/durable/src/testing/storage-conformance.ts`（**2,045** 行，跨 Memory / JSONL / SQLite / IndexedDB / **StoreStorage** **5** 个后端的参数化等价性套件；`StoreStorage` 另由 `npm run test:store` 复跑完整 Harness 套件） |

---

## 三、文档结构（10 篇深度专题 + 1 篇导航）

| 序号 | 专题文档 | 核心解决的问题与解剖对象 |
|---|---|---|
| **01** | [**01-doctrine-and-isolation.md**](01-doctrine-and-isolation.md) | **测试宪法与环境隔离机制**：解剖 `test.sh` 的 `env -i` 白名单、参数化命令、`RUSTUP_HOME`/`CARGO_HOME`/`NODE_EXTRA_CA_CERTS` 透传、`.pi-test-owned` 自毁守卫，以及"环境隔离而非 OS 沙箱"的诚实边界。 |
| **02** | [**02-testing-tiers.md**](02-testing-tiers.md) | **五级测试金字塔与执行路由矩阵**：Tier 1 九步 `npm run check`、`npm run build` 前置条件、8-job `os × name` CI 矩阵、`apps/p2`/`apps/p4` 独立车道与每日 `npm-audit.yml` 的分工。 |
| **03** | [**03-faux-provider-and-harness.md**](03-faux-provider-and-harness.md) | **虚拟模型驱动内核与 Agent 会话测试**：解密 736 行 `faux.ts`（剧本队列、流式 partial tool-call 参数、deferred 仿真）与 280 行 `harness.ts` 零 Token 驱动 Agent Loop 的机制。 |
| **04** | [**04-tui-headless-testing.md**](04-tui-headless-testing.md) | **TUI 无头测试与 Node:test 实践**：为什么 `packages/tui` 弃用 Vitest、改用 `node:test`；基于 `@xterm/headless` 的字符网格投影与 ANSI 转义流断言。 |
| **05** | [**05-durable-state-and-recovery.md**](05-durable-state-and-recovery.md) | **持久化事件流与状态机恢复测试**：解剖 `packages/durable` 109 份测试与 2,045 行 5 后端一致性套件，覆盖 crash-loop 终态、group-commit/deferred 进度、`ToolPark`/Signals/Gates、SQLite schema v3、`flushDir` 与 `pi.tool` v5 pending namespaces。 |
| **06** | [**06-smoke-and-interactive-tmux.md**](06-smoke-and-interactive-tmux.md) | **二进制本地 SSE 桩与 Tmux 受控交互测试**：解剖 `smoke-test-codemode-binary.mjs` 的本地微型 SSE 服务与 tmux `80x24` 无头终端屏显快照技术。 |
| **07** | [**07-evals-separation.md**](07-evals-separation.md) | **确定性回归与模型评测的分轨工程学**：`packages/evals/` 三 project 隔离、`without_docs`/`with_docs` Docker 配对对比、`codemode-tools.eval.ts` 与 `documentation-audit.eval.ts`。 |
| **08** | [**08-extension-testing-playbook.md**](08-extension-testing-playbook.md) | **Pi 扩展测试实战指南**：如何用 Pi 的测试哲学检验 Extension；从轻量契约 Mock 到基于 `test/suite/harness.ts` 与 `faux.ts` 的会话状态机全真仿真。 |
| **09** | [**09-supply-chain-and-protocol-conformance.md**](09-supply-chain-and-protocol-conformance.md) | **协议合规证据锁与工程守卫**：4 版本 MCP Conformance `baseline.json` 证据锁、AST 幽灵依赖防御、5 包 / 12 入口图预算、`install-lock` allowlist 与逐包 tarball 隔离消费冒烟。 |
| **10** | [**10-extension-repo-test-strategy.md**](10-extension-repo-test-strategy.md) | **Extension Repo 测试策略搭建指南**：把 DSH 插件测试政策（证据阶梯/承诺组合/自足检查单）移植到 pi 生态的构思方法、机制映射、反转要点与 repo 蓝图。 |

---

## 四、阅读建议与路径

- **快速掌握核心理念（10 分钟）**：
  先读本文件与 [01-doctrine-and-isolation.md](01-doctrine-and-isolation.md)。理解为什么 Pi 能够做到毫秒级确定性测试、为什么日常测试严禁触碰真实大模型，以及 `test.sh` 环境隔离的准确边界。
- **扩展与插件开发者（强烈推荐，30 分钟）**：
  精读 [03-faux-provider-and-harness.md](03-faux-provider-and-harness.md)、[08-extension-testing-playbook.md](08-extension-testing-playbook.md) 与 [10-extension-repo-test-strategy.md](10-extension-repo-test-strategy.md)。掌握如何利用 `harness.ts`、`faux.ts` 与 `createTestUiContext` 对扩展进行零 Token、高确定性自动化覆盖；为独立 extension repo 定测试策略时从第 10 篇的四问框架与 repo 蓝图入手。
- **端到端与界面发布人员（深潜）**：
  研读 [04-tui-headless-testing.md](04-tui-headless-testing.md) 与 [06-smoke-and-interactive-tmux.md](06-smoke-and-interactive-tmux.md)，掌握终端应用与独立发布二进制的自动化验收技巧；若涉及 `apps/p4` 插件或桌面壳测试，进一步查阅 `apps/p4/docs/testing.md`。
- **工程基建与架构师（深潜，40 分钟）**：
  研读 [02-testing-tiers.md](02-testing-tiers.md)、[05-durable-state-and-recovery.md](05-durable-state-and-recovery.md) 与 [09-supply-chain-and-protocol-conformance.md](09-supply-chain-and-protocol-conformance.md)，学习如何在 Monorepo 下构建幽灵依赖审计、入口图预算、安装锁、逐包消费冒烟、跨后端/跨环境一致性与标准协议证据锁。

---

## 五、矢量架构图谱集（figures/）

本专题在 `figures/` 子目录下配备了 5 张矢量架构图，均已同步至 `v1.10.0` 基线事实：

| 图解文件 | 对应章节 | 核心传达的视觉心智模型 |
|---|---|---|
| [**01-hermetic-sandbox.svg**](figures/01-hermetic-sandbox.svg) | [01 篇](01-doctrine-and-isolation.md) | `test.sh` 进程级环境隔离管道：宿主变量清洗、参数化命令、工具链/CA 透传、`.pi-test-owned` 自毁与非 OS 沙箱边界 |
| [**02-testing-pyramid-and-gates.svg**](figures/02-testing-pyramid-and-gates.svg) | [02 篇](02-testing-tiers.md) | 五级测试金字塔、Tier 1 九步 `npm run check`、`ci.yml` 8-job 并行矩阵与 `apps/p2`/`apps/p4` 独立车道 |
| [**03-faux-provider-state-machine.svg**](figures/03-faux-provider-state-machine.svg) | [03 篇](03-faux-provider-and-harness.md) | 粗暴 Mock 反模式 vs 全真宿主 + Faux 剧本（含流式 partial tool-call）驱动 Agentic Loop 零 Token 时序 |
| [**04-virtual-terminal-grid.svg**](figures/04-virtual-terminal-grid.svg) | [04 篇](04-tui-headless-testing.md) | `VirtualTerminal` 无头架构：ANSI 逃逸序列流映射为纯净二维字符矩阵与 `node:test` + `node:assert` 语义断言 |
| [**05-supply-chain-and-evidence-lock.svg**](figures/05-supply-chain-and-evidence-lock.svg) | [09 篇](09-supply-chain-and-protocol-conformance.md) | 4 版本 MCP `baseline.json` 证据锁、`install-lock` allowlist 与本地 Tarball 逐包隔离消费验证流程 |

---

## 版本史

- **v1.0.1**：删除 `npm-shrinkwrap.json`，安装锁定与生命周期脚本审核统一迁至 `packages/coding-agent/install-lock/` 与 `scripts/generate-coding-agent-install-lock.mjs`。
- **v1.2.0**：删除 experimental `packages/client`、`packages/protocol`、`packages/server` 三包；`scripts/coding-agent-consumer.mjs` 拆分为 `check-package-install.mjs` + `package-artifacts.mjs` + `local-package-install.mjs` + `coding-agent-smoke.mjs`；`durable-env.yml` 改名为 `env.yml` 并扩为四 job；`packages/env` 进入正式发布。
- **v1.4.0**：`packages/durable` 新增 `sleeping` 任务状态、`IndexedDbStorage` 第四后端与 `test-workers/vitest.config.ts`；新增 `scripts/check-model-catalog-compat.mjs`。
- **v1.5.0–v1.6.1**：新增 `packages/schema`（总子包 11→12）；`npm run check` 扩为 9 步（新增 `tsc --noEmit -p packages/coding-agent/examples/tsconfig.json`）；`faux.ts` 支持流式 partial tool-call 参数；Durable 引入批提交、延迟进度、移除 `watchEvents()` 与 `Harness.retryTask()`、新增 `StoreStorage`、`ToolPark`/Signals/Gates；`test.sh` 增加 `RUSTUP_HOME`/`CARGO_HOME` 透传；v1.5.1 曾短暂引入 `p2-cloud-bundle.yml`（后在 v1.9–v1.10 周期随 `p3` 线移除一并删除）。
- **v1.8.0–v1.10.0**：`ci.yml` 的 `test` job 扩为 `ubuntu-latest`/`macos-latest × coding-agent`/`durable`/`chord`/`other` 共 8 个并行 job（经 `scripts/test-suite.sh`，macOS 经 `./test.sh`）；`test.sh` 支持参数化命令；MCP Conformance 增第 4 个无状态协议版本 `2026-07-28`；Durable 升级 SQLite schema v3、`FileSystem.flushDir` 与 `pi.tool` v5 pending namespaces；新增 `apps/p4` 测试车道（含 24 份 `mutations.ts`）与 `.github/workflows/p4-mac.yml`。

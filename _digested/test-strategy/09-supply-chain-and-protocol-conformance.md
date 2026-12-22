# 09 — 协议合规证据锁与工程守卫：MCP Conformance、幽灵依赖防御与打包消费验证

单测全绿远不等于可以发版。在 Monorepo Agent 仓库里，最贵的发布事故往往发生在单测通过之后：Workspace 软链接掩盖了漏写的运行时依赖、某个 barrel 导出把轻量函数拖成数十 MB 模块图、`.tgz` 发包漏文件导致用户安装即崩，或者一次局部修复悄悄破坏了 MCP 协议握手。

Pi-mono 为此建立了一条**供应链守卫与契约证据锁**防线：静态期阻断幽灵依赖与模块图膨胀，协议期用四版本 `baseline.json` 锁定回归，发布期逐包隔离安装 `.tgz` 并校验原生二进制 SHA-256。

![供应链证据锁与扩展仓 CI 矩阵](figures/extension-repo-ci-matrix.svg)

**核心判断与边界**：
- **模块图与安装锁是显式成本合同**：`check-entry-graphs.mjs` 对 5 个包、12 条声明入口设文件数硬上限；`install-lock` 对 `hasInstallScript` 实施双向 allowlist，新增或过期条目都会报错。
- **MCP 合规基线不跳过已知缺口**：覆盖 `2025-03-26` 至 `2026-07-28` 四个协议版本，把已知未实现项记录进 `baseline.json`，做到回归、新失败、漏测三类零容忍，修好则强制更新基线锁住战果。
- **源码测试替代不了发包冒烟**：11 个公开包各自独享一个隔离消费者目录安装真实 `.tgz`；`pi-env` 的 8 目标 Rust daemon 在部署与启动前强制核验 SHA-256 并在 6 OS runner 实测发布产物。
- **一致性锁覆盖跨后端与跨 OS**：`storage-conformance.ts` 约束 5 个存储后端语义等价，`env-conformance.ts` 约束 Node 与 SSH `RemoteExecutionEnv` 行为一致；`npm-audit.yml` 与模型目录兼容检查作为独立调度补齐持续防线。

---

## 深水区：源码锚点、契约门禁与一致性套件全览

> **源码锚点**：
> - 协议合规基线测试：`packages/coding-agent/test/mcp-conformance/`（`run.ts`、`baseline.json`）
> - CI 工作流配置：`.github/workflows/ci.yml`（`mcp-conformance` Job）、`.github/workflows/npm-audit.yml`、`.github/workflows/env.yml`、`.github/workflows/env-daemons.yml`
> - 幽灵依赖防御脚本：`scripts/check-runtime-deps.mjs`、`scripts/check-runtime-deps.test.mjs`
> - 入口模块图预算守卫：`scripts/check-entry-graphs.mjs`
> - 每日依赖审计与豁免脚本：`scripts/npm-audit.mjs`
> - 安装锁与生命周期脚本 allowlist：`scripts/generate-coding-agent-install-lock.mjs`
> - 消费者真实打包冒烟：`scripts/check-package-install.mjs` + `scripts/package-artifacts.mjs` + `scripts/local-package-install.mjs` + `scripts/coding-agent-smoke.mjs`
> - 跨平台同构打包冒烟：`scripts/check-browser-smoke.mjs`
> - 模型目录发布前兼容门禁：`scripts/check-model-catalog-compat.mjs`、`scripts/model-catalog-minimum-version.mjs`
> - 跨后端与跨环境一致性套件：`packages/durable/src/testing/storage-conformance.ts`（**2,045** 行）、`packages/durable/src/testing/env-conformance.ts`（633 行）

---

## 一、为什么“单测通过”不等于“工程可用”？

在 Monorepo Agent 项目中，最隐蔽的发布事故往往发生在单测全绿之后：
1. **幽灵依赖泄漏（Ghost Dependency Leakage）**：子包 A 直接导入子包 B 或某个外部包，却未写入自身 `package.json` 的 `dependencies`。本地 Workspace 软链接会掩盖缺陷，发到 npm 后用户安装即报错；
2. **Barrel 文件内存暴涨（Module Graph Explosion）**：窄入口不慎引入 `export *` 或重依赖，令单函数导入拖拽数十 MB 模块图；
3. **发布包黑盒缺陷（Packaging Amnesia）**：打包遗漏文件或 `exports` 映射失效，只在外部消费者安装 `.tgz` 时暴露；
4. **外部协议退化（Protocol Drift）**：修复本地问题时意外破坏 Model Context Protocol（MCP）握手、OAuth 或 Schema 保留契约。

Pi-mono 为此构筑了一套**供应链守卫与契约证据锁（Supply-Chain Guards & Contract Evidence Locks）**防线。

---

## 二、MCP Conformance：四版本协议金标基线锁（Golden Baseline Lock）

Pi 在 `packages/coding-agent/test/mcp-conformance/` 引入了针对官方 MCP 合规套件的**证据锁机制**，并由 `.github/workflows/ci.yml` 的独立 `mcp-conformance` Job 强制执行：

```bash
npm run test:mcp-conformance
```

### 1. 覆盖全部 4 个协议版本

`packages/coding-agent/test/mcp-conformance/run.ts` 固定调度上游 `@modelcontextprotocol/conformance@0.2.0-alpha.11`，对 Pi 支持的全部 **4 个协议版本**逐一拉起场景服务器并驱动源码态 MCP 客户端（`client.ts`）：
- `2025-03-26`（OAuth 元数据向后兼容与端点回退）
- `2025-06-18`（初始化、工具调用与 Token 端点认证方法）
- `2025-11-25`（SSE 重试、OAuth scope 升级、CIMD、JSON Schema 2020-12 保留等）
- **`2026-07-28`**（无状态协议版本、请求元数据、AS 迁移、`iss` 参数与 `offline_access` 等场景）

### 2. `baseline.json` 四维拦截逻辑

官方套件包含部分 Pi 当前未实现的特性（例如 `2025-11-25` 下的 `elicitation-sep1034-client-defaults` 与 `2026-07-28` 下的部分 `request-metadata` 项）。Pi 不跳过这些场景，而是将全量通过/失败清单固化进 `packages/coding-agent/test/mcp-conformance/baseline.json`：

![Pi-mono 契约证据锁与发布消费验证体系](figures/05-supply-chain-and-evidence-lock.svg)

```
[运行 MCP 官方测试（4 个协议版本）]
        │
        ▼ 捕获全部 checks.json 与 pi-client.json
   与 baseline.json 逐项 Diff
        │
        ├─► 判定 1: 基线原本 passing 的检查现在 fail ──► 【立即判为失败 (Regression Block)】
        ├─► 判定 2: 出现基线未记录的新失败 ──► 【立即判为失败 (Unexpected Failure)】
        ├─► 判定 3: 基线声明的场景或检查未执行/未上报 ──► 【立即判为失败 (Missing Scenario)】
        └─► 判定 4: 基线原本 failing 的检查现在 pass ──► 【通过并提示 --update-baseline 锁定新成果】
```

这套**契约证据锁**允许系统以透明方式接纳已知局限，但对任何回归保持零容忍；一旦某项能力补齐，必须更新 `baseline.json` 把战果固化为不可逆的新基线。

---

## 三、Monorepo 供应链守卫：AST 幽灵依赖、模块图预算与安装锁

### 1. 静态 AST 审计幽灵依赖（`scripts/check-runtime-deps.mjs`）

针对历史事故 `#9132`（工作区解析与全量安装掩盖了缺失的运行时依赖），脚本调用 TypeScript 编译器 API 遍历子包源码：
- **类型擦除豁免**：`import type { Foo }` 编译后被完全擦除，不计入运行时依赖；
- **值导入强制核对**：所有运行时值导入必须在当前包 `package.json` 的 `dependencies` 中显式声明，否则在 `npm run check` 阶段直接阻断提交。

### 2. 入口模块图预算门禁（`scripts/check-entry-graphs.mjs`）

文件头部阐明了核心理念：
> *"Entry points are cost contracts. ... importing a 1-file pure function through a barrel costs ~37 MB of evaluated module graph, and nothing fails until someone measures a process."*

脚本沿工作区源码递归遍历值导入图（跳过 `import type` / `export type`），对 **5 个包、12 条声明入口**（加上 `./utils/*` 下针对 `./utils/validation` 的独立 override 共 **13 条文件数上限**）实施硬性预算与禁区检查：

| 子包 | 声明入口 | `maxFiles` 上限 | 关键禁区（`forbid`）/ 例外（`allow` / `overrides`） |
|---|---|---|---|
| `packages/schema` | `.` | **10** | 禁 `schema/src/formats/`（格式校验仅经 `./formats` 按需加载） |
| `packages/ai` | `./models` | **20** | 禁 `providers/`、`models.generated.ts`、`index.ts`、`utils/validation.ts`、`utils/string-enum.ts`；`allow` 例外放行 `packages/telemetry/src/index.ts` |
| `packages/ai` | `./utils/*` | **3**（覆盖 **`./utils/validation`: 42**） | 禁 `providers/`、`api/`、`index.ts`；`./utils/validation` 因校验引擎迁至 `pi-schema`（含验证器、强制转换与格式检查）单独设上限 42 |
| `packages/mcp` | `.` | **18** | 禁 `packages/schema/src/`、`mcp/src/config-schema.ts`（Schema 构建器仅经 `./config-schema` 加载） |
| `packages/codemode` | `.` | **12** | 禁 `codemode/src/cloudflare.ts`（Node/Bun 入口不碰 `cloudflare:workers`） |
| `packages/codemode` | `./portable` | **8** | 禁 `codemode/src/index.ts`、`runtime/host.ts`、`runtime/worker.ts`、`codemode/src/wasm.ts` |
| `packages/codemode` | `./cloudflare` | **9** | 同 `./portable`，确保 Workers 与浏览器不触达 Node 线程宿主与文件 WASM 加载器 |
| `packages/durable` | `.` | **123** | 禁 `packages/ai/src/index.ts`、`packages/ai/src/utils/string-enum.ts`、`packages/durable/src/images/`（WASM 图像处理器隔离在 `./images*`） |
| `packages/durable` | `./tools` | **27** | 禁 `packages/durable/src/images/`、`packages/schema/src/formats/` |
| `packages/durable` | `./images/pi-images` | **6** | 禁 `packages/durable/src/images/index.ts`、`images/node.ts`（隔离 Photon 1.9 MB WASM） |
| `packages/durable` | `./images/pi-images/cloudflare` | **7** | 同上，保证 Workers 仅携带轻量 `pi-images` |
| `packages/durable` | **`./images/fit`** | **103** | 禁 `images/index.ts`、`images/node.ts`、`images/pi-images/`（挂接 Harness 工具任务图，但不绑定具体图像处理器） |

预算并非一成不变的死数字，而是**显式成本合同**：新增依赖边导致文件数增加时，必须在脚本注释中逐条说明原因再调整上限；`allow` 白名单允许在精确路径上对宽泛 `forbid` 开小口，避免为绕过门禁而复制代码。

### 3. `install-lock`：安装锁与生命周期脚本 allowlist 守卫

`scripts/generate-coding-agent-install-lock.mjs` 从根 `package-lock.json` 提取 `@earendil-works/pi-coding-agent` 及其生产依赖树，生成 `packages/coding-agent/install-lock/{package.json,package-lock.json}`，并在 `npm run check` 中以 `--check` 校验同步性与安全性：
- 禁止 `link` 条目、禁止本地路径（`file:`/`workspace:`）解析、禁止 `dev`/`extraneous` 元数据混入、强制内部包版本与发布版本一致；
- **生命周期脚本双向 allowlist**：遍历全部锁文件条目，任何含 `hasInstallScript: true` 的包必须出现在 `allowedInstallScriptPackages` 白名单中否则直接失败；当前白名单**仅允许一项 `protobufjs@7.6.6`**（理由：`postinstall only warns about protobufjs version scheme mismatches`）。更关键的是，脚本同时执行**反向清理校验**——若白名单中登记的包已不在依赖树中，也会直接报错要求移除，防止陈旧例外残留。

### 4. 每日漏洞与签名审计（`.github/workflows/npm-audit.yml` + `scripts/npm-audit.mjs`）

`scripts/npm-audit.mjs` **不在本地 `npm run check` 链内**，而是由 `.github/workflows/npm-audit.yml` 每日定时（`cron: '37 7 * * *'`）及手动触发运行，先执行 `npm ci --ignore-scripts --no-audit --no-fund`，随后串联两道检查：
1. `node scripts/npm-audit.mjs`：运行 `npm audit --omit=dev --json`，对 `moderate` 及以上级别漏洞默认阻断；如确有不可适用项，须在脚本 `acceptedAdvisories` 表中按 advisory ID 写明受影响包与完整不适用理由，一旦修复版本装上或不再匹配，脚本会输出 `::warning::` 督促移除。当前 `acceptedAdvisories` 为空（`{}`），历史豁免均已清零；
2. `npm audit signatures --omit=dev`：校验生产依赖在 npm registry 的发布签名完整性。

### 5. 模型目录发布前兼容门禁（`scripts/check-model-catalog-compat.mjs`）

模型目录数据（`pi.dev` 下发给已发布客户端的 catalog）独立于代码发布。为避免新 catalog 引入旧客户端未实现的 API 导致线上崩溃，`publish-model-catalog.yml` 在发布前调用 `scripts/check-model-catalog-compat.mjs`：
- 读取 `scripts/model-catalog-minimum-version.mjs` 中的 `MINIMUM_PI_VERSION`（当前为 **`1.7.1`**，历经 `1.2.1` kimi-coding、`1.5.3` Chat Completions `supportsDeveloperRole`、`1.7.1` OpenRouter 图像双 API 拆分）；
- 拉取 npm 最新已发布版本的源码与 tarball 内 `dist/providers/data`，叠加待发布的新 catalog 后对该旧版 `pi-ai` 执行 `tsc --noEmit`——利用 TypeScript 对 provider 与 API 的类型绑定，在发布前拦截不兼容数据。

---

## 四、真实消费者打包冒烟与原生二进制供应链

### 1. 逐包隔离消费者冒烟（`scripts/check-package-install.mjs`）

普通单测运行在源码树上；发布前必须通过真实 `.tgz` 打包与消费者安装验证。整条链路拆分为四个模块：

| 脚本 | 职责 |
|---|---|
| `scripts/check-package-install.mjs` | 编排入口（`npm run check:package-install`）：建临时根，产 artifact set，逐包建隔离消费者工程、安装并冒烟 |
| `scripts/package-artifacts.mjs` | `produceArtifactSet()`：对全部 11 个公开发布包执行 `npm pack --ignore-scripts`、计算 SHA-512 摘要并落盘带哈希后缀的 `.tgz` |
| `scripts/local-package-install.mjs` | `installConsumer()` / `smokeTestNpmConsumer()`：生成仅以单个包为 direct dependency 的消费者工程，以 `file:` 协议真实安装、核验锁文件全部内部依赖指向本地 tarball，并校验包内全部字面 `exports` 与 `.d.ts` 文件真实存在 |
| `scripts/coding-agent-smoke.mjs` | `smokeTestCodingAgent()`：在隔离临时 home 下验证 `@earendil-works/pi-coding-agent` 的 ESM 核心导出（`createAgentSession`/`SessionManager.inMemory`/`ModelRuntime.create`）以及 `pi --version` CLI 输出与包版本一致 |

```javascript
// 选自 scripts/check-package-install.mjs 核心循环
const artifactSet = produceArtifactSet({ build: false, outDir: join(root, "artifacts"), repoRoot: process.cwd() });
for (const pkg of artifactSet.packages) {
  const directory = join(root, "consumers", packageConsumerDirectoryName(pkg.name));
  installConsumer({ artifactSet, directory, packageNames: [pkg.name] });
  smokeTestNpmConsumer({ artifactSet, directory, packageName: pkg.name });
  if (pkg.name === codingAgentName) smokeTestCodingAgent(directory);
}
```

每个公开包各自独享一个隔离消费者目录，防止多包混装互相遮蔽缺失依赖或坏导出。

### 2. `pi-env` daemon：随 npm 包分发的原生二进制供应链

`@earendil-works/pi-env` 把供应链守卫延伸到了随 npm 包分发的 8 目标交叉编译 Rust daemon：
1. **SHA-256 命名部署与启动前校验**：`packages/env/src/ssh.ts` 的 `daemonPath()` 将二进制部署到远端平台规范 Tools 目录（`remoteToolsDir()`，定义于 `packages/env/src/paths.ts`），命名为 `pi-env-<sha256前32位>`（Windows 附 `.exe`）；上传先写入临时文件并核验 SHA-256 后才原子 rename 到位，`sshConnectionFor()` 在每次启动命令前均由 `state.verified` 保证校验或部署完成；
2. **`npm pack` 清单 CI 校验**：`.github/workflows/env.yml` 的 `check` job 通过 `npm pack --dry-run --json` 断言包内包含全部 8 个目标二进制（`linux`/`android`/`darwin`/`windows` × `x64`/`arm64`）、`dist/`、`README.md`、`CHANGELOG.md`、`docs/protocol.md`，且不得混入 `src/`、`daemon/`、`test/`；
3. **Release 产物逐 OS 实测（"as shipped"）**：`.github/workflows/env-daemons.yml` 产出 8 目标 release 二进制，`env.yml` 的 `release-daemons` job 在 6 种 OS runner（含 `windows-11-arm` 与 Rosetta 下的 `darwin-x64`）上通过 `PI_ENV_DAEMON` 直接测试用户实际收到的 release 二进制。

---

## 五、跨后端与跨环境参数化一致性套件

### 1. 五后端存储一致性（`packages/durable/src/testing/storage-conformance.ts`，2,045 行）

`packages/durable` 支持 **5 个存储后端**：`MemoryStorage`、`JsonlStorage`、`SqliteStorage`、`IndexedDbStorage` 与基于 Chord Store 的 **`StoreStorage`**。

为保证五种后端语义严格等价，全量状态机与批提交回执契约抽象为 runner 无关的 `createStorageConformance()` 与 Vitest 适配器 `registerStorageConformance()`（共 **2,045 行**）：
- `memory-storage.test.ts`、`jsonl-storage.test.ts`、`sqlite-storage.test.ts`、`sqlite-cloudflare.test.ts`、`indexeddb-storage.test.ts` 与 `store-storage.test.ts` 仅提供各自的存储工厂（以及跨 reopen 工厂），即可挂载全部一致性断言；
- `StoreStorage` 另通过 `npm run test:store`（`packages/durable/vitest.store.config.ts`）以模块 alias 方式复跑 25 份完整 Harness 套件，确保零偏移。

### 2. 跨 OS / 跨机器执行环境一致性（`packages/durable/src/testing/env-conformance.ts`，633 行）

同构的 `createEnvConformance()` / `registerEnvConformance()`（633 行）将 `NodeExecutionEnv` 与 `packages/env` 的 SSH `RemoteExecutionEnv`（`packages/env/test/conformance.test.ts`）纳入同一套断言（覆盖 argv exec、输出窗口、`flushDir` 与 native/polling 文件监听），叠加 differential 随机操作对比与 `env.yml` 5 OS 矩阵，把契约锁扩展到跨机器与跨操作系统。

---

## 六、Issue 驱动的复盘测试文化（Issue-Referenced Regression Culture）

`AGENTS.md` 明确规定：
> *"When regressions tests for fixing a github issue, add a comment with the github issue number next to the test."*

在全仓测试中随处可见绑定事故现场的注释（如 `#9099`、`#9132`、`#11139`、`#12683`），使回归测试本身成为**可执行的事故复盘报告（Executable Postmortems）**，阻止后续重构无意间删掉关键防御逻辑。

---

## 七、总结：Pi-mono 工程测试体系四大支柱

| 支柱维度 | 核心代表 | 解决的本质工程问题 |
|---|---|---|
| **进程级环境隔离** | `test.sh`（`env -i`、参数化命令、`.pi-test-owned`） | 消除宿主机凭据/配置泄漏与磁盘残留 |
| **全真状态机仿真** | `faux.ts`（736 行，含 partial tool-call）+ `harness.ts`（280 行） | 0 Token、毫秒级驱动 Agentic Loop 闭环 |
| **发布与供应链守卫** | 14 步并行 `npm run check`（`scripts/check.mjs`，AST 幽灵依赖 / 5 包 12 入口图预算 / `install-lock` allowlist）+ 每日 `npm-audit.yml` + 逐包 `check:package-install` + `pi-env` release-commit 构建校验 | 消除 Monorepo 幽灵依赖、依赖投毒与发包不可用 |
| **标准契约证据锁** | 4 版本 MCP `baseline.json` + 2,045 行 5 后端 `storage-conformance.ts` + `env-conformance.ts` + 模型目录兼容门禁 | 跨外部协议、跨存储、跨 OS 与跨客户端版本的长周期防退化 |

---

## 版本史

- `v1.0.1`（`581e7ba78`，closes `#5653`）：删除 `npm-shrinkwrap.json`，安装锁定与生命周期脚本审核统一迁至 `packages/coding-agent/install-lock/` 与 `scripts/generate-coding-agent-install-lock.mjs`。
- `v1.2.0`：删除原单一脚本 `scripts/coding-agent-consumer.mjs`（以及已随 experimental 栈消失的 `dist/client`/`dist/experimental` 断言），拆分为 `check-package-install.mjs` + `package-artifacts.mjs` + `local-package-install.mjs` + `coding-agent-smoke.mjs` 四模块，升级为逐包隔离消费者冒烟。
- `v1.8`–`v1.10`：MCP Conformance 新增第 4 个无状态协议版本 `2026-07-28`；`check-entry-graphs.mjs` 扩至 5 包 / 12 条声明入口（新增 `packages/schema`、`packages/mcp`、`packages/codemode` 与 `durable` `./images/*` 预算）；`storage-conformance.ts` 扩至 2,045 行并纳入第 5 后端 `StoreStorage`；`pi-env` daemon 远端路径迁至 `remoteToolsDir()` 平台目录；`scripts/npm-audit.mjs` 历史 `node-forge` 豁免随修复移除、`acceptedAdvisories` 归零。

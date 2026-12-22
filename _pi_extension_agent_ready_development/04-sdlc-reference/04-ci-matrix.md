# 04 CI 矩阵：每个检查的触发器与分流

pi-mono 的质量检查不是单一「全仓检查」按钮，而是按事件与路径分流的一组工作流。回答「CI 是否通过」之前先问「哪个 CI、哪个 job、什么触发」。基线与逐条证据见 `../_evidence/render.md`。

![检查分流：哪个触发器跑哪些检查](./figures/trigger-routing.svg)

## 主 CI：ci.yml

触发：push 到 `main`、push `v*.*.*` release tag（因发布脚本把 release commit 与下周期 changelog commit 一并推送，`push: branches: [main]` 不会单独构建 release commit，由 tag run 负责构建并交给 `preview-packages.yml` 发布）、以及面向 `main` 的 PR。`concurrency` 对 `pull_request` 按 `github.ref` 取消旧 run，对 `push` 按 `github.sha` 隔离且不取消（确保每个 release commit 都有独立 verdict 供 Mac 签名）。`ci.yml` 包含五个 job：

[E034](../_evidence/render.md#e034)

- **build-check**（Linux runner）：Node 22、`npm ci --ignore-scripts`、`npm run build`、**打包 preview 包并上传 artifact**（保留 3 天，仅在 `push` 或本仓分支 PR 上执行）、`npm run check`（14 步并行，见 [03 页](03-check-pipeline.md)）、再通过 `Fetch the newest release tag` 拉取最新 `v*.*.*` tag 并运行 `npm run check:released-changelogs`（核对已发布 changelog 段落未被篡改）。
  > 本基线拆出两件事：① `npm test` 移进下面的矩阵 job；② 新增 `Pack preview packages` + `Upload preview packages` 两步，把构建产物作为 artifact 交给 `preview-packages.yml` 发布到 `pkg.earendil.com`。这个 workflow **只读 artifact 作为数据，从不 checkout 或运行 PR 代码**（其头部注释明说），覆盖三条发布线：`main` 推送更新 `main` ref；本仓分支 PR 更新 `pr-<number>` ref（合并删分支时由 `delete` 事件删除对应 PR ref，不再用公开仓默认禁止的 `pull_request_target`）；**通过 CI 的 `v*.*.*` release tag 推送**则在该 tag 下永久保留产物并移动 `latest` ref（预发布 tag 如 `v1.2.3-rc.1` 不移动 `latest`，不在 `main` 上的 tag 不发布），使内部用户在 CI 绿后即可安装而不必等待 npm 发布。只有 `pkg.earendil.com` 允许该仓库、该 workflow（在 `main` 上）与其中每个包时上传才被接受。

- **pi-roam-checks**（Linux runner，Node 26 `check-latest: true`）：`npm ci --ignore-scripts`、`npm run build`，在 `apps/roam` 跑仓库级快检（`api-surface`、`mutation-paths`、`assert-operands`、`catalogs`、`entry-points`、`testing-register`、`plugin-api-boundary`、`plugin-kit`、`plugin-scaffold`、`plugin-check`、`plugin-commands`、`new-plugin`），再跑 `npm run check`、`npm run test:recipes`、`npm run test:examples`，并将 `npm run examples:write` 输出与 `examples/hello` 逐文件 `diff -r`。

- **pi-roam-register-floor**（Linux runner，`node: [26.15.1]`）：在 Pi Roam 的最低 Node 版本（`engines.node >= 26.15.1`）上单独验证 `test/testing-register.test.ts`。

- **test**（矩阵 job，`fail-fast: false`）：**`os: [ubuntu-latest, macos-latest] × name: [coding-agent, durable, chord, other]` 共 8 个 job**。Linux 上跑 `scripts/test-suite.sh <suite>`（已纳入 `pi-coding-agent-isolated`、`durable-*`、`chord-isolated` 等隔离 vitest project；`other` 跑 `test:scripts`、`packages/tui` `node:test` 与其余所有 vitest project）；macOS 上跑 `./test.sh scripts/test-suite.sh <suite>`（`test.sh` 在无参全量跑时显式检查 `rg`/`fd`、透传 `PI_ENV_DAEMON_CACHE`，并默认开启按运行隔离的 `NODE_COMPILE_CACHE`）——工作流注释写明 FSEvents、socket 路径长度与时序在 macOS 上不同，Linux CI 从来看不到那些失败。系统依赖按 OS 分开安装（Linux `apt` 装 `fd-find`/`ripgrep`，macOS `brew install fd ripgrep`），`durable` 与 `chord` 两档仍然跳过。**按包分片是为了让最慢与最快的测试互不阻塞**——`fail-fast: false` 保证一档失败不取消其余。

  其中 `pi-env` 的 Rust daemon 构建步骤在 `test` 矩阵中仅对 `other` 档执行（`if: matrix.name == 'other'`，`npm run build:daemon --workspace packages/env`），确保 `packages/env` 的测试不会跑到一个未构建的 daemon 上。

- **mcp-conformance**（独立 Linux runner，见 `ci.yml`）：工作流内注释说明其性质：

  > Runs pi's MCP client from source against the pinned official conformance suite and fails on regressions against packages/coding-agent/test/mcp-conformance/baseline.json.


  即协议兼容是普通 PR CI 的独立质量边界，不被「npm test 已覆盖」概括。

[E035](../_evidence/render.md#e035)

根 `npm test` 现已改为 **`node scripts/test-all.mjs`**：并行启动根 vitest（按根配置覆盖 **18** 份 vitest 配置文件，其中 `packages/coding-agent` 的 `test` 脚本串行跑主配置与 `vitest.isolated.config.ts`）以及 `scripts` 与 `pi-tui` 的 `node:test` 套件（包括 `packages/evals` 的基础单测，其 `test` 与需要真实模型的 `eval`/`eval:host`/`eval:docs` 是两回事）。CI 按档调 `scripts/test-suite.sh`，对 `other` 档展开为 `test:scripts` + `packages/tui` + 其余 vitest project。

[E036](../_evidence/render.md#e036)

## 专门工作流

### env.yml（环境多平台检查）

工作流名是 `Environments`（**v1.0.3 时名为 `Durable env`、文件名为 `durable-env.yml`**）。v1.2.0 的触发面扩大为三类：

- push 到 `main` 或 `durable-env-*` 分支（旧的分支约定保留），**限路径** `packages/durable/src/env/**`、`packages/durable/src/tools/**`、`packages/durable/test/env-*`、`packages/env/**`、以及两个 env 工作流文件自身；
- 面向 `main` 的 PR，同样限这些路径；
- 手动 `workflow_dispatch`。

即它从 v1.0.3 的「工作分支检查、不在普通 PR 上跑」变成了**路径门控的 PR 检查**。**四个 job**（`daemons`、`check`、`release-daemons`、`tests`）：

- **daemons**：复用 `env-daemons.yml`（`uses: ./.github/workflows/env-daemons.yml`），为每个受支持平台/架构原生构建 pi-env daemon 并上传为 `pi-env-<platform>-<arch>` artifact。
- **check**：`needs: daemons`；Linux 上完整 build、check，下载 daemon artifact 到 `packages/env/bin`，再校验 `npm pack` 的文件清单**恰好**包含 `dist/*`、`README.md`、`CHANGELOG.md`、`docs/protocol.md` 与八个平台的 `bin/pi-env-<name>/pi-env[.exe]`，且不含 `src/`、`daemon/`、`test/`。
- **release-daemons**：`needs: daemons`；**六平台** matrix `ubuntu-latest`(linux-x64)、`ubuntu-24.04-arm`(linux-arm64)、`macos-latest`(darwin-arm64)、`macos-latest`(darwin-x64，走 Rosetta)、`windows-latest`(windows-x64)、`windows-11-arm`(windows-arm64)，对 daemon 的**发布构建**跑 pi-env 测试。
- **tests**（先前遗漏，2026-10-14 轮次 0011 补入）：`fail-fast: false`，**五** OS matrix —— `ubuntu-latest`、`ubuntu-24.04-arm`、`macos-latest`、`windows-latest`、`windows-11-arm`。跑 cargo fmt/clippy/test（desktop 配置）、构建 daemon、跑 durable env 测试与 pi-env 测试，并在 Linux 上先装 OpenSSH server 以覆盖 bootstrap 测试（`if: runner.os == 'Linux'` → `command -v sshd || test -x /usr/sbin/sshd || (sudo apt-get update && sudo apt-get install -y openssh-server)`）。**它是 v1.0.3 `env-tests` job 的改名续存体**（同为五 OS matrix），不是新增能力。

[E037](../_evidence/render.md#e037)

> 与 v1.0.3 的差异不止改名：v1.0.3 是 `check`（Linux 上 build/check/durable vitest）+ `env-tests`（**五** OS matrix）；v1.2.0 是 `daemons` + `check`（加了 pack 清单校验）+ `release-daemons`（**六**平台，且构建的是发布形态的 daemon）+ `tests`（**五** OS matrix，即 `env-tests` 的续存体）。**订正**：本节曾写作"三个 job"并漏掉 `tests`，据此得出的"`check` + `env-tests` → `daemons` + `check` + `release-daemons`"这条 delta 也是错的——`tests` 在 v1.0.3 与 v1.2.0 都存在，只是改了名。

### nix.yml

触发五类：`v*.*.*` tag、面向 `main` 且命中 Nix/lock/package/install-lock/model-catalog 相关路径的 PR、`Publish Model Catalog` 工作流成功后的 `workflow_run`、每日 schedule（catch 无 PR 直推 main 的打包漂移）、手动。行为：pin job 在非 tag 场景刷新 stale 的模型目录 pin；**现行比对判据已扩为 `provider/type/api` 模型组**（不再只看 type），tag 上 pin 不可改；build job 在 x86_64-linux/aarch64-linux/aarch64-darwin 三系统 `nix build`，x86_64-linux 上另跑 `nix flake check --all-systems --no-build`，然后对产物跑 `pi --version`/`--help` smoke，tag 构建还要求 `--version` 输出恰等于 tag 版本号；tag 全系统成功后 `update-stable` 把 `stable` 分支**非强制 fast-forward** 到 release commit——注释明确「stable 永不回退到旧 release」；非 PR 的 main 上 pin 有更新时由 bot commit 回 main。

[E038](../_evidence/render.md#e038)

### npm-audit.yml

触发是每日 schedule（`37 7 * * *`）与手动 dispatch，不在任何 PR 上跑。步骤：`npm ci --ignore-scripts --no-audit --no-fund`、`node scripts/npm-audit.mjs`（production-only audit）、`npm audit signatures --omit=dev`。`npm-audit.mjs` 的门槛与豁免规则：audit level 为 `moderate`，未接受的 moderate 及以上 advisory 失败；已接受 advisory 必须匹配包名并给出不适用理由，条目过期（修复版已装）时警告要求清理。它验证 registry 签名与生产依赖漏洞面，不证明源码安全。

[E039](../_evidence/render.md#e039)

### publish-model-catalog.yml（数据发布链）

模型目录（pi.dev 运行时可见的模型元数据）是独立于 npm 代码发布的数据链，generate 与 publish 分离：

- 触发：CI 成功后（workflow_run，限 main）、命中相关路径的 PR（只 generate）、工作日 UTC 8–13 点每小时的 schedule、手动。
- **generate** job：`npm ci --ignore-scripts`、生成 JSON、`check:model-catalog` 校验、**`check:model-catalog-compat`（近期新增）**、上传 artifact——PR 上只到这一步。兼容检查取最新 npm release 的 tag 源码 + tarball 的 `dist/providers/data`，叠上新目录后对那版 pi-ai 跑 `tsc`；它需要 `fetch-depth: 0`，release 早于 `MINIMUM_PI_VERSION` 时跳过。**这是「已发布客户端会直接读到新目录」的防线**。
- **publish** job：需要 schedule/workflow_run 或手动且 `inputs.publish=true`；另有 Europe/Vienna 工作日 10:00–15:00 的发布窗口限制，schedule 只允许 10/12/14 点（手动 publish 可越过，见 `publish-model-catalog.yml`）。发布脚本（`scripts/publish-model-catalog.mjs`）拒绝：缺 `anthropic`/`openai`/`openrouter` 任一必需 provider、provider shard 与全量目录不一致、重复 model identity、legacy 目录不是 chat 投影、chat 模型数少于 500；以全量目录的 SHA-256 作为 revision；revision 已是当前时不重复上传，先传 immutable revision 对象、最后传 no-store index。

[E040](../_evidence/render.md#e040)

### 桌面应用与 Pi Roam 发布线

- **p2-mac-nightly.yml**（仍然活跃）：每日 UTC `0 3 * * *` 及手动 `workflow_dispatch` 触发，在 `macos-latest` 与 `p2-mac-release` environment 上挑选 `main` 最新通过 CI 的 commit，对 `apps/p2-mac` 执行 Developer ID 签名、公证、打包 DMG，并通过 OIDC 发布到 `pkg.earendil.com` 的 `pi-mac`/`nightly` Sparkle 频道（无新提交时跳过构建，绝不在 PR 上跑）。
- **Pi Roam 六条专用工作流**（原 `p4-mac.yml` 已删除）：`pi-roam-release.yml`（可复用，打包并在 release commit 上运行 Pi Roam 发布测试，被 `build-binaries.yml` 调用）、`pi-roam-mac-release.yml`（`apps/roam-mac` 签名公证与 Sparkle 发布，校验 commit 已获 `ci.yml` 独立 verdict）、以及 Windows 线的 `pi-roam-windows-build.yml`、`pi-roam-windows-ci.yml`、`pi-roam-windows-release.yml`、`pi-roam-windows-verify.yml`（`apps/roam-windows` `dotnet publish` 与 x64/ARM64 验证签名）。
- 原 `p2-cloud-bundle.yml` 已在同期删除。上述桌面应用与平台发布线均不在普通 PR 的主 CI 内。

### 全仓 21 个工作流总览

| 类别 | 工作流 | 触发器 | 职责与详页 |
|---|---|---|---|
| 主 CI 与预览包 | `ci.yml` | `push`（`main`、`v*.*.*`）、`pull_request`（`main`） | `build-check` + `pi-roam-checks` + `pi-roam-register-floor` + 8-job `test` + `mcp-conformance`（本页） |
| 主 CI 与预览包 | `preview-packages.yml` | `workflow_run`（`CI`）、`delete`（分支） | 发布 `main` / `pr-<N>` / `v*.*.*` + `latest` 到 `pkg.earendil.com`（本页） |
| 平台与环境 | `env.yml` | 路径门控 `push`/`pull_request`、`workflow_dispatch` | `daemons` + `check` + `release-daemons`（6 平台）+ `tests`（5 OS）（本页） |
| 平台与环境 | `env-daemons.yml` | `workflow_call`、`workflow_dispatch` | 原生编译 8 个目标架构 `pi-env` Rust daemon（支持 `stamp` 参数，被 `env.yml`、`build-binaries.yml` 及 Mac/CLI 工作流复用） |
| 打包与供给链 | `nix.yml` | `v*.*.*` tag、路径 PR、`workflow_run`（模型目录）、每日 `43 5 * * *`、手动 | 刷新 stale pin、三系统 Nix build + smoke、tag 后 fast-forward `stable`（本页、[07 页](07-release-and-recovery.md)） |
| 打包与供给链 | `npm-audit.yml` | 每日 `37 7 * * *`、`workflow_dispatch` | production-only audit（moderate）+ registry 签名校验（本页） |
| 打包与供给链 | `publish-model-catalog.yml` | `workflow_run`（`CI`）、路径 PR、工作日 `17 8-13 * * 1-5`、手动 | 生成并校验模型目录（含 compat 检查）并发布到 R2（本页） |
| 桌面应用 | `p2-mac-nightly.yml` | 每日 `0 3 * * *`、`workflow_dispatch` | `apps/p2-mac` 签名公证 DMG → `pkg.earendil.com` Sparkle `nightly`（本页） |
| Pi Roam 发布线 | `pi-roam-release.yml` | `workflow_call`、`workflow_dispatch` | 打包并验证 `@earendil-works/pi-roam` tarball（供 `build-binaries.yml` 调用） |
| Pi Roam 发布线 | `pi-roam-mac-release.yml` | `workflow_dispatch`（及发布触发） | `apps/roam-mac` 签名公证与 Sparkle 发布（校验 commit CI verdict） |
| Pi Roam 发布线 | `pi-roam-windows-build.yml` | `workflow_call` | `apps/roam-windows` `dotnet publish`（`win-x64` / `win-arm64`） |
| Pi Roam 发布线 | `pi-roam-windows-ci.yml` | 路径门控 `push`/`pull_request` | 调用 build + 临时证书签名 + verify（x64/ARM64） |
| Pi Roam 发布线 | `pi-roam-windows-release.yml` | `workflow_dispatch` | 签名并发布通过 `pi-roam-windows-ci.yml` 的 Windows 构建 |
| Pi Roam 发布线 | `pi-roam-windows-verify.yml` | `workflow_call` | 在 x64/ARM64 runner 上安装、校验并启动签名产物 |
| 正式发布 | `build-binaries.yml` | `push: tags: ['v*']`、`workflow_dispatch` | 源码归档编 6 平台二进制、smoke、draft Release、8 目标 daemon、npm OIDC 发布、`pi-roam-release`/`publish-pi-roam`、R2 公告、公开 Release（[07 页](07-release-and-recovery.md)） |
| 贡献准入 | `issue-gate.yml` | `issues: opened`、`workflow_dispatch` | 新贡献者 issue 打 `untriaged` 并默认以 `not_planned` 关闭（[01 页](01-contribution-gates.md)） |
| 贡献准入 | `pr-gate.yml` | `pull_request_target: opened` | 未获 `pr` 权限的贡献者 PR 默认关闭（[01 页](01-contribution-gates.md)） |
| 贡献准入 | `approve-contributor.yml` | `issue_comment: created` | 维护者 `lgtmi`/`lgtm` 评论自动写回 `.github/APPROVED_CONTRIBUTORS`（[01 页](01-contribution-gates.md)） |
| 标签与诊断 | `issue-triage-labels.yml` | `issues: [reopened, labeled]` | 重开/标 `no-action` 清标签；`mcp`/`codemode`/`durable` 自动指派并在已关闭时重开（[01 页](01-contribution-gates.md)） |
| 标签与诊断 | `remove-labels-on-close.yml` | `issues: [closed]` | 关单时摘除 `inprogress` 与 `untriaged`（[01 页](01-contribution-gates.md)、[02 页](02-issue-diagnosis-and-session-import.md)） |
| 标签与诊断 | `issue-analysis.yml` | `issues: labeled`、`issue_comment: created` | 双重鉴权后在 CI 跑 `pi /is`，导出 secret gist 与 `/ir` 接续指令（[02 页](02-issue-diagnosis-and-session-import.md)） |

## 「不在普通 PR CI」清单

以下检查存在，但触发器不在普通 push `main`/PR `main` 的主 CI 内（**主仓要求**，逐条以上文引用为证）：

1. pi-env daemon 的**六平台发布形态**测试（`env.yml` 的 `release-daemons`；注意该工作流自 v1.2.0 起是**路径门控**的，改到 `packages/env/**` 等路径时会在 PR 上跑，其它 PR 不跑——所以它不在主 CI 内，但也不再是"只在工作分支上跑"）；
2. Nix build、flake check、`stable` fast-forward（路径触发的 PR + tag + schedule + workflow_run）；
3. npm production audit 与 registry 签名校验（每日 schedule/手动）；
4. 桌面应用构建、签名公证与发布（`p2-mac-nightly.yml` 每日 schedule/手动，`pi-roam-mac-release.yml` 与 `pi-roam-windows-*.yml` 专用线）；
5. 发布二进制的多平台 smoke、npm 发布、packed consumer 安装验证（tag 管线，见 [07 页](07-release-and-recovery.md)）；
6. 真实模型行为评估（`npm run eval`/`eval:host`/`eval:docs`，需要 `PI_PROVIDER`/`PI_MODEL`，主 CI 命令清单里没有它们，见 `packages/evals/README.md`）；

[E041](../_evidence/render.md#e041)
7. `.husky/pre-commit` 与 lockfile commit gate（本地 hook，见 [03 页](03-check-pipeline.md)）。

## 反例

- 「CI 绿」只证明 `build-check`、`pi-roam-checks`、`pi-roam-register-floor`、`test` 的 8 个 job（4 档 × Linux/macOS）与 `mcp-conformance` 通过，不证明上表专门工作流全部通过，更不证明真实模型行为、Nix 产物或发布二进制可用。
- **路径门控 ≠ 每次必跑**：`env.yml` 只有改动 `packages/env/**`、`packages/durable/src/env/**`、`packages/durable/src/tools/**`、`packages/durable/test/env-*` 或它自身时才会触发。"CI 绿"在一次只改文档的 PR 上并不包含 env 检查。
- workspace `test` 脚本随主 CI 运行 ≠ evals 的真实模型评估随主 CI 运行；`packages/evals` 的普通单测跑，`eval:*` 不跑。
- schedule 类检查（audit、Nix pin）只在触发时刻对当时状态成立，不随每个 commit 更新。
- 以上分流是 pi-mono 的**主仓要求**；独立扩展仓的 CI 触发设计是**仓库自定**，可参考「按变更路径分流重检查」的思路（[08 页](08-applicability-boundary.md)）。

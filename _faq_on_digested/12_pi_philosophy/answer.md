# Pi 的理念：简单、可预测、可观察、上下文可控

讨论“极简”很容易滑向功能数量崇拜。Pi 真正坚持的并不是“什么都不做”，而是**核心克制、过程可检查、工作流由用户塑造**——同时把复杂度放进命名清晰、可替换、可测试的边界，并由人承担理解改动与组合安全的责任。

![Pi 理念五支柱与五份专题证据映射图](figures/pi-philosophy-pillars.svg)

**先记住 4 个核心判断**：

- **最小核心是范围纪律，不是空白运行时**：需分清 `agent` 运行核、`coding-agent` 应用会话树与独立的 `durable` 持久运行时；`Chord`、`telemetry`、`durable` 各自承载必要的复杂合同。
- **可控与可检查都有明确边界**：Pi 仍会自动执行会话持久化、压缩与瞬时失败默认重试（宿主判断完成应等待 `agent_settled`）；JSONL 会话账本也不是逐字节网络抓包。
- **“You must understand your code” 同时落在治理与门禁**：新贡献者 issue/PR 默认自动关闭（`lgtmi`/`lgtm` 资格准入），配合 14 步并行 `npm run check`（`scripts/check.mjs`，覆盖 `packages/*` 与 `apps/roam`）、entry-graph 成本合同与消费端独立安装验证。
- **控制权伴随着代价**：用组装、升级、维护、安全与理解成本，换取职责受控、上下文可调与宿主选择权——不是换取永久稳定或一键全局 rollback。

> **Pi 的重点不是“功能越少越好”，而是让用户理解并控制 agent 的上下文和工作流：核心保持克制，过程尽量可检查，能力可扩展，也可被其它宿主驱动。**
>
> 这是对作者自述与当前仓库合同的归纳，不是官方逐字宣言，也不是“所有设计都由一个原因决定”的证明。

本文初稿核对自源码锚点 `cb18c7cbc89d5becbb4ea2e490a6e7ad0e989f04`，现已对齐本目录统一研究基线（见 [目录索引](../README.md) 与 [`_evidence/corpus.json`](../_evidence/corpus.json)）。作者文章发表于 **2025-11-30**，用于确认当时的动机；当前行为另用仓库 docs 与源码核对。完整证据及限制见 [研究账本](research.md)。

---

## 深水区：原生动机、五层落点、安全边界与版本增量

## 一、原生动机：为什么要自己造一个 harness？

[作者的设计自述](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)直接提出几个需要：

- **简单、可预测的工具**，不希望不断加入自己不用的产品能力，并随之改变模型行为；
- **准确控制进入模型上下文的内容**，而不是由 harness 在不可见处注入；
- **检查与模型交互的过程**，拥有清楚记录的 session format，能自动处理会话；
- **在 agent core 上构建其它 UI**，以及使用不同 provider 和自托管模型。

原话 “if I don't need it, it won't be built” 表达的是作者当时的范围纪律，不是 Pi 永久不新增功能的保证。同文曾说不会支持 MCP；当前仓库已经提供 MCP。这恰好说明：**应抽取动机，并持续核对实现，不能把历史功能清单冻结成理念。**

当前 [根 README](../../README.md#pi) 给出更适合当下的表达：

> “Adapt Pi to your workflows, not the other way around.”

它同时说 Pi 有 powerful defaults，但不把 sub-agent、plan mode 固化为内置工作流；用户可以自己构建或安装 package。**有默认值，与不强迫所有人使用同一套工作流，并不矛盾。**

## 二、这些动机如何共同约束设计？

这不是从一个口号必然演绎所有结构，而是几组相互支持的取舍：

| 动机或纪律 | 当前设计落点 | 不能据此推出什么 |
|---|---|---|
| 克制核心责任 | 不属于 core 的功能优先写 extension，hook 也需讨论 | 所有核心新功能都会被拒 |
| 工作流由用户塑造 | 工具、命令、事件、UI、provider 可扩展 | 任意扩展组合都正确、安全 |
| 控制模型可见输入 | 分层 prompt、项目指令、按需 skills、分支与压缩 | prompt 越短，规则就必然越有效 |
| 检查交互过程 | JSONL 会话、事件、SDK 状态接口 | 会话文件等于原始网络抓包或精确执行重放 |
| 构建替代宿主 | interactive、print/JSON、RPC、SDK | API 永久兼容，或所有宿主都有完整 TUI 能力 |

来源：[贡献哲学](../../CONTRIBUTING.md#philosophy)、[扩展合同](../../packages/coding-agent/docs/extensions.md)、[SDK](../../packages/coding-agent/docs/sdk.md)、[会话格式](../../packages/coding-agent/docs/session-format.md)。

## 三、五个可以落到事实的理念侧面

### 1. 核心克制：最小不是空白

[贡献规则](../../CONTRIBUTING.md#philosophy)明确写出 core-minimal，要求不属于核心的能力成为 extension；连扩展 hook 也要避免不可维护的膨胀和复杂交互。

这里必须分清三个层次：

- **Agent 运行核**：[agent 包](../../packages/agent/README.md)提供 loop、工具执行合同、消息与运行中状态；
- **coding-agent 应用层**：[SDK 会话合同](../../packages/coding-agent/docs/sdk.md#session-storage)包含 CLI/TUI/RPC/SDK、扩展、内置工具和 `SessionManager` 的会话树；
- **独立 durable 运行时**：[durable 包](../../packages/durable/README.md)提供另一套持久会话、任务与文档运行时。它不是 coding-agent JSONL 会话的同义词。

因此，v1.0.0 把内层 durable/harness 能力迁出 agent 包，**不等于 coding-agent 的会话持久化也迁走了**。

### 2. 工作流可塑：扩展是有合同的能力入口

[扩展文档](../../packages/coding-agent/docs/extensions.md#extensionapi-methods)列出工具、命令、事件、消息、持久化、provider、MCP 和 UI 等入口（发现与加载路径见 [Extension Locations](../../packages/coding-agent/docs/extensions.md#extension-locations)）。其价值是不用为了每种用户工作流都扩大核心，而不是“核心可以任意拼成任何运行时”。

例如，计划或任务扩展可以把状态写到会话条目；不同用户也可以直接维护计划文件。两者都是选择，不是只有文件才符合 Pi 哲学。

扩展并非无约束：[事件合同](../../packages/coding-agent/docs/extensions.md#handler-composition)规定加载顺序、返回值效果与组合行为；[生命周期合同](../../packages/coding-agent/docs/extensions.md#long-lived-resources-and-shutdown)要求正确启动、关闭资源。这些合同帮助理解当前行为，**不构成跨版本兼容承诺**。

### 3. 上下文可控：可编辑的输入，不是“不管理状态”

[system prompt 实现](../../packages/coding-agent/src/core/system-prompt.ts)按区段、工具、项目上下文与 skills 组装输入；[skills 文档](../../packages/coding-agent/docs/skills.md)说明先提供能力索引，需要时再读取完整指令。

一个具体例子：用户可以写计划文件，让 agent 按需读入，也可以用 `/tree` 换到另一条会话分支。前者改变工作资料，后者改变会话上下文路径。**编辑磁盘文件并不自动刷新模型已经看到的内容**，仍需读取或重新加载相应资源。

Pi 也会自动管理状态：会话持久化、上下文压缩、请求恢复都由程序承担。用户控制的是规则、输入与导航入口，而不是亲手执行每一步状态维护。见 [会话操作](../../packages/coding-agent/docs/sessions.md)和[重试设置](../../packages/coding-agent/docs/settings.md#network-and-retries)。

### 4. 可观察与可嵌入：终端不是唯一宿主

[根 README](../../README.md#pi)列出 interactive、print/JSON、RPC 和 TypeScript SDK；[SDK](../../packages/coding-agent/docs/sdk.md)允许宿主在进程内驱动 `AgentSession`。本文把这种结构概括为“library-first”，**不是声称官方宣布了唯一产品优先级或开发先后顺序**。

[会话格式](../../packages/coding-agent/docs/session-format.md)记录消息、prompt/tool 声明变化、compaction 等事实；[SessionManager](../../packages/coding-agent/docs/sdk.md#session-storage)保留分支并重建模型上下文。

但“可观察”有边界：扩展可以做请求级 context 变换或强制替换 prompt；部分 provider stream 事件不持久化。会话账本不是每次网络请求的逐字节记录，也不是重启工具执行的保证。见 [扩展的 context 与 prompt 合同](../../packages/coding-agent/docs/extensions.md#handler-composition)。

### 5. 人要理解自己的改动：控制权伴随责任

[CONTRIBUTING 的 The One Rule](../../CONTRIBUTING.md#the-one-rule)直接要求：

> “You must understand your code.”

可以用 AI 写代码，但不能提交自己不理解的改动。[人工 review 规则](../../CONTRIBUTING.md#why-not-let-ai-triage-everything)也明确 AI 可以辅助，最终维护者决策仍由人作出。

这是 Pi 原生理念的重要组成部分：**可观察、可定制不是放弃理解的理由，而是帮助人承担判断责任。** 该贡献治理规则不能被扩大成“Pi 运行时从不自动决策”。

## 四、安全与失败恢复：两个容易过度归纳的边界

### 安全：不内置 OS 隔离，不等于没有安全机制

[README 的权限声明](../../README.md#permissions--containerization)说 Pi 默认使用启动它的用户和进程权限，不内置限制文件、进程、网络或凭据访问的 permission system。

当前仍有[项目资源信任控制与安全建议](../../packages/coding-agent/docs/security.md#understand-project-trust)、[工具拦截合同](../../packages/coding-agent/docs/extensions.md#tool-events)。它们不等同于 OS 隔离。若需要更强边界，应核对[隔离文档](../../packages/coding-agent/docs/containerization.md)：全进程容器与只把内置工具转到 VM 的扩展，覆盖范围不同；后者不自动隔离 host 上的其它扩展代码。

### 恢复：业务判断与程序恢复不是同一层

工具失败通常以 `isError` 返回模型，模型可以选择改参数或换方案；但 coding-agent 对瞬时请求失败有**默认开启的自动重试**，也有自动压缩与溢出恢复。见 [settings](../../packages/coding-agent/docs/settings.md#network-and-retries)。

因此，“harness 报告，模型/人裁决”只适合描述部分业务选择，不能作为全局定律。集成宿主判断完成时，应等待 [`agent_settled`](../../packages/coding-agent/docs/extensions.md#lifecycle-overview)，不能仅看到 `agent_end` 就认为自动工作结束。

## 五、代价是什么？

- **组装成本**：复杂计划、委派与团队流程需要选择、审计和维护扩展，不是开箱全家桶。
- **升级成本**：核心职责克制不等于 SDK/Extension API 永久兼容，宿主仍需复核合同。
- **上下文成本**：项目指令、skills 索引、工具声明、扩展和历史都占预算；不能拿历史 prompt token 数证明当前必然更有效。
- **安全责任**：启动权限、凭据、远端工具和扩展代码都要纳入威胁模型。
- **理解责任**：类型检查与 examples 能发现部分错误，不能替人证明组合语义正确。

合理的总结是：**用组装、维护和理解成本，换取职责受控、上下文可调与宿主选择权；不是换取永久稳定或零风险。**

## 六、研究支撑如何分工？

- 本 FAQ：回答“Pi 为什么这样设计”，给出原生动机、当前落点和代价。
- [研究账本](research.md)：保存一手证据、版本锚点、限制和反例；不把既有 `_digested` 当作者自述。
- [理念证据地图](../../_digested/composition/15_pi_philosophy_evidence_map.md)：提供主张到资料的入口，不再重复整套总论。
- [配置哲学](../../_digested/composition/1_core_philosophy.md)：把理念转成用户配置决策。

既有专题使用的外部分析框架保留其历史出处；这与本 FAQ 只从 Pi 一手材料建立原生论证并不冲突。

## 三句话记住 Pi

1. **最小核心是范围纪律，不是功能数量崇拜。**
2. **上下文可调、过程可检查、宿主可替换，但程序仍承担自动状态管理与恢复。**
3. **使用者能塑造工作流，也要理解改动、审计扩展并承担维护与安全责任。**


## sync-0010 增量（本基线）

- **依赖规则扩展到内部包**：`AGENTS.md`（Dependency and Install Security 节）从 "Direct external deps" 改为 "Direct **registry** deps, **including internal workspace deps**"；`scripts/check-pinned-deps.mjs` 删除了内部包豁免，所有 registry 依赖必须是精确版本（实测仓库内已无 `^`）。
- **发布前多了一道数据兼容门禁**：模型目录会直接服务已发布的 pi，发布前用 `check-model-catalog-compat.mjs` 对最新 release 的 pi-ai 做类型校验；不兼容时先升 `MINIMUM_PI_VERSION`。
- **release 必须先 pin 最新模型目录再构建**（`scripts/release.mjs` 的 `pinAndBuildWithNewestModelCatalog`），否则发布脚本失败——把"数据也是发布物"写进了流程。
- **entry-graph 成本合同上调**：`packages/ai` 的 `./models` 15→20，`packages/durable` 根 66→73（此后演进至 123），并新增 `allow` 例外（`scripts/check-entry-graphs.mjs`）。

## sync-0021 增量（v1.10.0→v1.11.0，基线 v1.11.0）

- **`p4` 正式更名并发布为 `Pi Roam`**：原开发目录 `p4` 三件套更名为 `apps/roam`（锁步发布 `@earendil-works/pi-roam@1.11.0`，4,734 文件，`engines.node >= 26.15.1`）、`apps/roam-mac` 与 `apps/roam-windows`；`AGENTS.md` 扩至 170 行 / 2,935 词 / 15 节，`## Working on Pi Roam` 指向 `apps/roam/docs/README.md`。`apps/roam/docs/things-decisions.md` 文首仍标注 `items 1 to 247`，正文实际最大编号达 **273** 条。
- **检查、测试与钩子管线重构**：`npm run check` 从 9 步串行 shell 改为 **14 步并行 `scripts/check.mjs`**（10 步根检查 + 4 步 `roam` 检查），`npm run check:all` 对齐 CI 全量 Biome；`scripts/check-model-type-comparison.mjs` 替代原 Biome Grit 插件；`typescript` 升至 **`7.1.1-rc`**，`scripts/check-runtime-deps.mjs` 切到稳定 TypeScript 7.1 API（`typescript/ast`、`typescript/fs`、`typescript/sync`）；移除 `husky` 依赖改由 `scripts/git-hooks.mjs`（`prepare`/`build`）管理 `.husky/`，`.husky/pre-commit` 精简为 3 步（移除 `apps/p2` 触发块与重复 `browser-smoke` 块）；`npm test` 改为 `node scripts/test-all.mjs` 并行跑根 vitest、`scripts` 与 `pi-tui` `node:test`，`packages/coding-agent` `test` 跑 `vitest --run && vitest --run --config vitest.isolated.config.ts`，全仓 `vitestConfigs` 达 **18** 个。
- **CI、发布与成本合同**：`.github/workflows/` 由 16 增至 **21** 个（删除旧 `p4` mac workflow，新增 `pi-roam-release.yml`、`pi-roam-mac-release.yml`、`pi-roam-windows-{build,ci,release,verify}.yml`）；`ci.yml` 新增 `pi-roam-checks`（Node 26）与 `pi-roam-register-floor`（`26.15.1`），push 并发组按 `github.sha` 隔离且不取消；`build-binaries.yml` 新增 `pi-roam-release`/`publish-pi-roam`，Mac 应用与 Pi Roam CLI 改由 `env-daemons.yml`（带 `stamp`）从发布 commit 直接构建 `pi-env` daemon，不再从 npm 搬运 pin；`scripts/check-entry-graphs.mjs` 的 `packages/durable` `./images/fit` 预算 **102 → 103**。
- **运行底座与模型演进**：Chord 扩至 **27** 个代码子路径导出（新增 `./files`）、**386** 个源码文件，store schema 升至 **v4**（link protocol 仍为 `v5`），contract schema 改为首次读取懒校验，`watch()` 首跑失败持续等待初值（`ERNDL-1797`），新增 `CodeCache`、`HostExports`（`ERNDL-1887`）与磁盘比对 dirty 标记（`ERNDL-1781`）；Durable 的 `abort()` 返回 `{ withdrawn }`，新增 codemode parking（`#12026`）、`subject()`、`onRunEnd()`（27 个 harness 文件 / 7,743 行 spec）；`pi-env` 新增 `pi-env http`、Windows ConPTY 与 tagged `TerminalForeground`；`pi-ai`/`coding-agent` 新增 Claude Opus/Sonnet 5.6、Gemini Helium（`google-ai-ultra` 默认）、Clef 2、`models.json` classifier/image、`ModelRuntime.dispose()`（`#11692`）与 `@` 纯路径补全（`#12758`）。

## sync-0018–0020 增量（v1.8.0→v1.10.0，历史记录）

- **AGENTS.md 的 apps 分区变了**（v1.9.0）：「Working on p3」整节删除，原 `p4` 一节改成「按其 `docs/README.md` 给出的 reading path 读」（现 `apps/roam/docs/README.md`）；v1.9.1 再加一条命令纪律——源码 checkout 没有 pi-env daemon，跑 p2 或文件补全测试前要先 `npm --prefix packages/env run build:daemon`。
- **原 `p4` 流程文档重组**（v1.9.0）：`process.md` 从 `Doing a package`（计划先行 → Implementation → Review ↔ Polish → Sign-off）重写为 `How we work`（小步直推 main → 部署到测试 Pi → 真人上手 → 再评审回合）；旧实践文档与 `tutorial/` 删除，新增 `developing.md`、`base.md`、`data.md`、`harness.md`、`page.md`、`plugins.md`、`apps.md`、`sessions.md`、`things.md` 与 `recipes/`。**「坑表」这条负知识实践随之消失**；新流程写的是「Comments and docs say why, never history」。同期 `things-decisions.md` 文首虽仍标注 `items 1 to 247`，实际编号条目已增至 **260** 条（至 `sync-0021` 为 **273** 条）。
- **CI 形状变了**（v1.10.0）：`test` job 从 4 档 Linux 矩阵变成 `os × name` 8 job（`ubuntu-latest`/`macos-latest` × `coding-agent`/`durable`/`chord`/`other`），Linux 调 `scripts/test-suite.sh`，macOS 通过 `./test.sh` 跑同一套件；`test.sh` 接受参数替换被隔离执行的命令；`preview-packages.yml` 的 cleanup 从 `pull_request_target: closed` 改为 `delete` 事件；旧 cloud-bundle workflow 删除、新增原 `p4` mac workflow（`sync-0021` 已由 `pi-roam-*.yml` 替代）。
- **成本合同上调**（v1.10.0）：`packages/durable` 的 `./images/fit` 预算 100 → 102（pending namespace 解析新增 **2** 个可达文件：`packages/durable/src/harness/namespaces.ts` 与 `pi-codemode` 的 `names.ts`；`sync-0021` 再上调至 **103**）。
- **发布面**（v1.10.0）：当时 release skill 第 4 步曾新增「pi-env 发布后把原 `p4` mac 壳的 daemon pin 移过去」（`sync-0021` 改为从发布 commit 直接构建 daemon）；「`patch` = 修复 + 新增、`minor` = Breaking」这条约定被 `packages/chord` v1.9.1（patch）自带的 Breaking 打破——版本号不能用来推断有没有 Breaking。
- **工具生命周期**：pending namespaces 让「工具是否已注册」变成带状态的等待（coding-agent `registerPendingNamespace()`、codemode `pendingNamespaces`、durable `pi.tool` v5），代价是 `codemode` 的 `reachesTools` 不再返回工具（Breaking）。

## sync-0016–0017 增量（v1.6.1→v1.8.0，历史记录）

- **AGENTS.md 新增第一条"性能成本"型规则**（v1.7.0）：不要用 `JSON.stringify`/规范 JSON/拼文本键比较值——每次比较都会分配；按 identity（值共享时）或逐字段比较，`Map` key 的唯一文本键构建一次就留着。此前三条 Code Quality 都是"边界/类型"型，这条把规则面扩到热路径成本。
- **键位常量改名对齐源码**（v1.7.0）：`DEFAULT_EDITOR_KEYBINDINGS`/`DEFAULT_APP_KEYBINDINGS` → **`TUI_KEYBINDINGS`**（`packages/tui`）/ **`APP_KEYBINDINGS`**（`packages/coding-agent`）；"禁硬编码 key 检查"的规则文本不变。
- **apps 立法继续**（v1.8.0）：当时新增原 `p4` 章节（先读 `docs/README.md` 再按序读指南，现迁至 `apps/roam/docs/README.md`），p3 节注明 guides 已迁入——"方向"从 p3 转到 `p4`（现 `Pi Roam`），规则同步跟着走。
- **治理观测**（v1.8.0）：当时根 `check` 链仍 9 步、脚本行号不变（新增的 MCP `./config-schema` 需要先 `npm run build` 才有 `dist`，否则 `tsc` 报模块缺失）；原 `p4`（现 `apps/roam`）自带 `npm run check` / `npm test` / `bench:compare`，`sync-0021` 起 `apps/roam` 的 4 步检查已并入根 14 步 `scripts/check.mjs`，`apps/p2` 仍在根 check 之外。
- **发布面**：12 个包的 lockstep 版本从 1.6.1 → 1.8.0；`scripts/release.mjs` 的 bump 改为调用根脚本 `npm run version:<target>`（内部仍是 `npm version ... --workspace packages` + `sync-versions.js` + lockfile 刷新）。

## sync-0012–0015 增量（v1.5.1→v1.6.1，基线 v1.6.1）

- **AGENTS.md 四轮新增四条规则**：禁运行时检查类型已保证的值（v1.5.1）→ 修法先看 sibling 实现（v1.6.0）→ tagged union 禁 `in`（v1.6.1）→ Reviews 节"评审报告等齐再汇总"（v1.6.1）。前三条是同一条主线的收紧（"运行时检查必须有 decided 边界"），且 v1.6.1 的规则在**同 release** 被代码执行（durable/chord 12 条 Breaking 全按 tagged union 改形）——"规则粒度 = 执行者精确度"的又一实例，且规则与实现同节奏。
- **Chord v2 Code Style 绑定范围扩到全包**（v1.5.1）：`src/next/` → `src/`；规则文本不变，路径随 v2 转正搬家（`docs/next`→`docs`、`test/next/examples`→`test/examples`）。
- **AGENTS.md 开始为 apps 层立法**：Writing p2 plugin code / Building p2's web UI（指向 `.pi/skills/p2-ui.md`）/ Working on p3 三节（v1.5.1–v1.6.0）——规则全集的边界从 packages 扩到 apps；新规则面出现时文档与规则同步立法。
- **治理面变化**：根 `check` 链 8→9 步；v1.6.0 新增链外 `check:released-changelogs`（发布后 changelog 校验——继"数据也是发布物"之后，changelog 也成了发布物门禁）；`issue-gate.yml` 重写、关单标签清理拆出 `remove-labels-on-close.yml`；根 README 首行新增"新贡献者的 issue/PR 默认自动关闭、维护者每日复核"——贡献门收紧；`undici` 升 8.12.4（六个安全公告，#12200）。`scripts/issues` 本机批量 triage 工具删除（v1.5.1）。

# Research · 「Pi 自扩展底座 vs DSH Creator 模式」证据账本

## 证据范围与版本

- **Pi 侧**：全部一手代码与文档断言均在统一研究基线（见 [`../README.md`](../README.md) 与 [`_evidence/corpus.json`](../_evidence/corpus.json)）下核验，登记为 `[E214]`–`[E229]`，由 `verify-evidence.mjs` 对照 release tag 机器核验。
- **DSH 侧**：仅引用 `/Users/bowhead/deepseek-harness/_faq_on_digested/03_preset-modes-specialty/04-creator-mode.md`（下称 DSH 04）的已核实结论，不在本仓重新取证。
- **社区侧**：综合 [`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md) 中已核实的一手博文与仓库（Armin Ronacher 博文、`romiluz13/pi-agent-skills` 等）及开源社区 Pi 扩展生成 skill 实践；外部动态仓库不纳入 tag 级 `_evidence/claims.json`。

## 主张 → 证据

### 1. Pi CLI 将自扩展设为默认会话一等用法（非独立预设）

- **产品入口显式鼓励自建扩展**：[E214](../_evidence/render.md#e214) — 根 [`README.md`](../../README.md) 明确表述 *"Ask Pi to build what you want, or install a package that does it your way."*。
- **扩展文档首行即自扩展指令，并指明 `/reload` 放置目录**：[E215](../_evidence/render.md#e215) — [`packages/coding-agent/docs/extensions.md`](../../packages/coding-agent/docs/extensions.md) 首行声明 `> Pi can create extensions. Ask it to build one for your use case.`，随后标出 `~/.pi/agent/extensions/` 与 `.pi/extensions/` 自动发现及 `/reload` 热重载规则。

### 2. Pi CLI 的知识底座：`<docs>` 主题地图 + 路径适配 + 全量文档/活例随包分发

- **默认系统提示词注入 `<docs>` 主题地图**：[E216](../_evidence/render.md#e216) — [`packages/coding-agent/src/core/system-prompt.ts`](../../packages/coding-agent/src/core/system-prompt.ts) 的 `buildSystemPromptSections()` 注入 `promptSections.docs`，列出 13 个主题路由，规定 `docs/...` 与 `examples/...` 按包目录而非 cwd 解析，并要求修改 harness 前通读文档、示例与交叉引用。
- **跨分发形态路径解析**：[E217](../_evidence/render.md#e217) — [`packages/coding-agent/src/config.ts`](../../packages/coding-agent/src/config.ts) 提供 `getReadmePath()`、`getDocsPath()`、`getExamplesPath()`，基于 `getPackageDir()` 统一覆盖源码 checkout、npm 安装与独立二进制。
- **文档与活例随 npm 包分发**：[E218](../_evidence/render.md#e218) — [`packages/coding-agent/package.json`](../../packages/coding-agent/package.json) 的 `files` 包含 `docs`、`examples`、`schemas`；基线 tag 下 `packages/coding-agent/docs/` 含 43 篇 `.md`，`packages/coding-agent/examples/extensions/` 含 78 个可运行示例扩展（不含索引 `README.md`）。

### 3. Pi CLI 的零编译加载与 Agent 自触发热重载模式

- **`jiti` 别名与虚拟模块免编译运行**：[E219](../_evidence/render.md#e219) — [`packages/coding-agent/src/core/extensions/loader.ts`](../../packages/coding-agent/src/core/extensions/loader.ts) 的 `getAliases()` 将 `@earendil-works/pi-*`（及旧 `@mariozechner/pi-*` 兼容名）与 `typebox` 映射到宿主入口，独立二进制模式则走 `VIRTUAL_MODULES`，使单个 `.ts` 文件无需构建或独立 `node_modules` 即可执行。
- **Agent 自触发安全热重载范式**：[E220](../_evidence/render.md#e220) — [`packages/coding-agent/examples/extensions/reload-runtime.ts`](../../packages/coding-agent/examples/extensions/reload-runtime.ts) 演示 `reload_runtime` 工具：因工具拿不到 `ExtensionCommandContext` 且运行中不能原地 reload，工具仅置标志并返回 `terminate: true`，待 `agent_settled` 空闲触发后经 `pi.sendUserMessage("/reload-runtime", { expandPromptTemplates: true })` 执行 `ctx.reload()`。

### 4. Pi CLI 的安全模型：不靠工具级审批，靠隔离边界 + 项目 `/trust`

- **安全边界定义**：[E221](../_evidence/render.md#e221) — [`packages/coding-agent/docs/security.md`](../../packages/coding-agent/docs/security.md) 明确声明：Pi 默认以启动用户的 OS 权限运行且不在每次工具调用前审批；盯着 transcript、使用 project trust 或人工 review 都**不构成安全边界**，真正的安全边界来自容器、VM 或受限 OS 账号隔离；project trust 仅门控工作目录启动资源的自动加载。

### 5. Pi Roam（`apps/roam`）的类 Creator 四层闭环（L1–L4）与 AX 机制

- **L1 缓存稳定的 `identity` 段**：[E224](../_evidence/render.md#e224) — [`apps/roam/plugins/docs/identity-section.ts`](../../apps/roam/plugins/docs/identity-section.ts) 只在会话持有 `Work on This device` 且 docs 可读时追加本机源码与 Chord/Durable/pi-ai `.d.ts` 路径，其余情况下文本不变以保住 provider prompt cache。
- **L2 实时读盘 `pi.docs` 与独立插件仓指南**：[E222](../_evidence/render.md#e222)、[E225](../_evidence/render.md#e225)、[E228](../_evidence/render.md#e228) — [`apps/roam/docs/README.md`](../../apps/roam/docs/README.md) 按任务给出必读文档、Token 预算（`bytes / 3.5`）、`recipes.md` 配方标题与 Skip 清单；[`apps/roam/plugins/docs/README.md`](../../apps/roam/plugins/docs/README.md) 注册 `pi__docs__tools`（`list`/`read`），每次调用直接读盘（零缓存、免 apply、1 MiB 上限），大部头文档强制分节读；[`apps/roam/plugins/docs/docs-tools.ts`](../../apps/roam/plugins/docs/docs-tools.ts) 的 `DOCS_INSTRUCTIONS` 显式遵守 code mode 400 字符上限；[`apps/roam/docs/writing-plugins.md`](../../apps/roam/docs/writing-plugins.md) 配套 `apps/roam/examples/hello/` 与 `pi-roam plugin check`。
- **L3 构建期 `HostExports` 校验与浏览器 `pageErrors` 回流**：[E227](../_evidence/render.md#e227) — [`packages/chord/src/node/plugins/host-exports.ts`](../../packages/chord/src/node/plugins/host-exports.ts) 在构建期静态校验 ES 模块对宿主包的命名导入；[`apps/roam/plugins/control/agent-plugins.ts`](../../apps/roam/plugins/control/agent-plugins.ts) 的 `apply()` 返回受影响插件的 `pageErrors` 计数，并经 `errors` 工具读回浏览器最新报错。
- **L4 内置控制插件 13 个工具与 `fetchPlugin` 解压上限**：[E223](../_evidence/render.md#e223)、[E226](../_evidence/render.md#e226)、[E228](../_evidence/render.md#e228) — [`apps/roam/plugins/control/tool-names.ts`](../../apps/roam/plugins/control/tool-names.ts) 与 [`apps/roam/plugins/control/worker.ts`](../../apps/roam/plugins/control/worker.ts) 在 `pi__control__plugins` 下暴露 13 个工具（`apply`、`config`、`errors`、`restart`、`list`、`switch`、`sources`、`install`、`remove`、`update`、`retry`、`check_updates`、`new`）；`new` 经 [`apps/roam/plugins/control/new-plugin.ts`](../../apps/roam/plugins/control/new-plugin.ts) 的 `makeAndInstall()` 脚手架建仓并挂为 folder source；`restart` 限定 `scope: "main"` 与 `replay: "safe"`，借助 `api.memo()` 在重启后原地续跑；全部工具受 `Work on This device` 门控。[`packages/chord/src/node/plugins/install.ts`](../../packages/chord/src/node/plugins/install.ts) 提供 `maxUnpackedBytes` 防解压炸弹。
- **跨包 AX（Agent Experience）机制**：[E229](../_evidence/render.md#e229) — 全仓未使用 `AX` 术语，但落地了实打实的机制：[`packages/codemode/src/discovery.ts`](../../packages/codemode/src/discovery.ts) 的 `CODEMODE_DESCRIPTION` 明示沙箱无 Node/浏览器 API；[`packages/coding-agent/src/core/agent-session.ts`](../../packages/coding-agent/src/core/agent-session.ts) 的 `missingToolError`/`directCallError` 与 [`packages/durable/src/codemode/codemode.ts`](../../packages/durable/src/codemode/codemode.ts) 的 `scriptOnlyHint()` 在模型误直接调用 code mode 工具时指引改用 `await tools.X(args)`。

### 6. DSH 侧对照依据（二手引用，不跨仓复核）

- 5 处 YAML 差分（`cordis.patch.yml` vs `standard.patch.yml`）、`persona.prefix` 仅追加 53 字节、`excludedSkills: [official-plugins, personalized-pages]`、省略 `tool-document`、条件启用 `tool-plugin-market` 与软依赖保护：DSH 04 第一节。
- 四层知识底座（`harness-dev-context` KV-Cache 分离、`dsh-doc` 17 篇 `references` + 2 套模板 + `app.asar` 规避、`dsh-upgrade-plugin`、`cordis_inspect` 10 Provider + 1.64 MB 编译期 AST 目录与 CI freshness 门禁）：DSH 04 第二节。
- `plugin_manager` 8 种操作单次 `danger-full-access` 提权审批、权威 `application` 回执与后台 `creation-recommendations` 子代理工厂 + `validateGeneratedBundle()`：DSH 04 第三节。

## 证据薄弱处

1. **DSH 侧为二手引用**：本篇不复核 DSH 仓库源码或行号，DSH 侧事实边界止步于 DSH 04 文档所记版本。
2. **Pi CLI“无运行时活体自省工具”属缺证归纳**：核对过默认内置工具集、`packages/coding-agent/src/core/` 与内置扩展清单，未见等价于 `cordis_inspect` 的只读 AST/契约探查工具；不排除第三方社区包自行提供类似扩展。
3. **社区扩展生成 Skill 未逐一做实测评测**：`romiluz13/pi-agent-skills`、`creating-pi-extensions`、`Dwsy/pi-extensions-skill` 等外部仓库属于生态实践参照，其维护状态与对当前基线的适配度会随时间漂移，使用前需按各自仓库现状复核。
4. **DIY 三件套中的精简 Skill 尚未在当前仓库落盘实测**：`answer.md` 第六节给出的是可直接组装的架构配方与约束清单；若后续需要落地可复用的个人/团队 Creator Skill，应配合真实任务做一轮命中率对比验证。

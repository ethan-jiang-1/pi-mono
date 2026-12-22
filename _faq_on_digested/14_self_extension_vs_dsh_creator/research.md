# Research · 「Pi 自扩展底座 vs DSH Creator 模式」证据账本

## 证据范围与版本

- **Pi 侧**：全部一手代码与文档断言均在统一研究基线（见 [`../README.md`](../README.md) 与 [`_evidence/corpus.json`](../_evidence/corpus.json)）下核验，登记为 `[E214]`–`[E223]`，由 `verify-evidence.mjs` 对照 release tag 机器核验。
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

### 5. `apps/p4` 的类 Creator 闭环：任务阅读地图 + 活体热应用与断点续跑重启

- **任务级阅读契约与「Developing p4 in p4」**：[E222](../_evidence/render.md#e222) — [`apps/p4/docs/README.md`](../../apps/p4/docs/README.md) 按任务给出必读文档、Token 预算（`bytes / 3.5`）、`recipes.md` 配方标题、源码路径与禁止通读清单；[`apps/p4/docs/developing.md`](../../apps/p4/docs/developing.md) 记录在本地 dev Pi 内让 Agent 直接改 checkout 并区分 **Inside**（插件/页面改动）与 **Beside**（底座改动防自杀）两种工作姿势。
- **内置控制插件的 `apply` 与 `restart` 工具**：[E223](../_evidence/render.md#e223) — [`apps/p4/plugins/control/worker.ts`](../../apps/p4/plugins/control/worker.ts) 注册 `pi__control__plugins` 命名空间工具：
  - `applyTool` 返回结构化 `ApplyToolAnswer`（`applied` 含插件列表与逐行 `file:line:column: text` 报错及 `restartNeeded`；控制插件自身重载时返回 `replaced`）；
  - `restartTool` 限定 `scope: "main"` 与 `replay: "safe"`，借助 `api.memo()` 记录重启前服务器启动时间戳，在 supervisor 拉起新服务器与 worker 后自动恢复会话并返回 `{ restarted: true }`；两者均受 `Work on This device` 能力授权门控。

### 6. DSH 侧对照依据（二手引用，不跨仓复核）

- 5 处 YAML 差分（`cordis.patch.yml` vs `standard.patch.yml`）、`persona.prefix` 仅追加 53 字节、`excludedSkills: [official-plugins, personalized-pages]`、省略 `tool-document`、条件启用 `tool-plugin-market` 与软依赖保护：DSH 04 第一节。
- 四层知识底座（`harness-dev-context` KV-Cache 分离、`dsh-doc` 17 篇 `references` + 2 套模板 + `app.asar` 规避、`dsh-upgrade-plugin`、`cordis_inspect` 10 Provider + 1.64 MB 编译期 AST 目录与 CI freshness 门禁）：DSH 04 第二节。
- `plugin_manager` 8 种操作单次 `danger-full-access` 提权审批、权威 `application` 回执与后台 `creation-recommendations` 子代理工厂 + `validateGeneratedBundle()`：DSH 04 第三节。

## 证据薄弱处

1. **DSH 侧为二手引用**：本篇不复核 DSH 仓库源码或行号，DSH 侧事实边界止步于 DSH 04 文档所记版本。
2. **Pi CLI“无运行时活体自省工具”属缺证归纳**：核对过默认内置工具集、`packages/coding-agent/src/core/` 与内置扩展清单，未见等价于 `cordis_inspect` 的只读 AST/契约探查工具；不排除第三方社区包自行提供类似扩展。
3. **社区扩展生成 Skill 未逐一做实测评测**：`romiluz13/pi-agent-skills`、`creating-pi-extensions`、`Dwsy/pi-extensions-skill` 等外部仓库属于生态实践参照，其维护状态与对当前基线的适配度会随时间漂移，使用前需按各自仓库现状复核。
4. **DIY 三件套中的精简 Skill 尚未在当前仓库落盘实测**：`answer.md` 第六节给出的是可直接组装的架构配方与约束清单；若后续需要落地可复用的个人/团队 Creator Skill，应配合真实任务做一轮命中率对比验证。

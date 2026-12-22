# 答案：Pi CLI 靠零仪式单文件自扩展，Pi Roam 已补齐 L1–L4 类 Creator 四层闭环（且自带一整套务实 AX 设计）

刚看完 DSH 的 Creator 模式，最容易误判“Pi 缺少一个专门开发插件的模式”。把两代 Pi 和 DSH 摊开对照，事实比直觉更有层次：

- **Pi CLI（`packages/coding-agent`）没有独立 Creator 预设，也没有活体自省工具**，但它把自扩展做进了默认会话：`<docs>` 地图 + 78 个活例 + `jiti` 免编译单文件 + `/reload`。
- **Pi Roam（`apps/roam`，`@earendil-works/pi-roam`）已经正面补齐 L1–L4 四层闭环**：缓存稳定的 `identity` 段、零缓存实时读盘的 `pi.docs`、构建期 `HostExports` 校验与浏览器 `pageErrors` 回流，外加 **13 个**全生命周期控制工具（含 `new` 脚手架与 Durable 断点续跑 `restart`）。
- **两边的根分歧不是“有没有自开发底座”，而是两条刻意保留的设计边界**：Pi 不维护离线全量 AST Service/Slot 目录，也不做逐次工具提权弹窗。

![DSH Creator vs Pi CLI vs Pi Roam 自扩展四层对照图](figures/self-extension-three-way.svg)

## 核心判断与边界

- **为什么 Pi CLI 不单开 Creator 模式**：DSH Creator 相对 Standard 的一大核心改动是**做减法**（`excludedSkills` 屏蔽日常消费推荐卡片、摘掉 `tool-document`）。Pi CLI 默认就是极简裸核（默认 4 工具、极短系统提示），本身没有消费级卡片噪音，因此无需单独切换去噪模式。
- **Pi CLI 赢在插件极轻，短在缺少活体自省与权威安装回执**：单 `.ts` 文件免编译即可运行，78 个真实示例可供模型直接 `read` 照抄；但没有像 `cordis_inspect` 那样的 AST 契约目录，也没有权威 `applied`/`restart-required` 状态机。
- **Pi Roam 已正面建起类 Creator 四层闭环**：当插件拆成 server / worker / page 三端后，Pi Roam 没有止步于文档，而是落地了 `identity` 动态权限路径（L1）、`pi.docs` 实时读盘与 `pi:writing-plugins`（L2）、`HostExports` 静态导出校验 + `errors` 浏览器报错回流（L3）、以及 13 个 `pi__control__plugins` 工具（L4）。
- **安全模型完全分道扬镳**：DSH 用工具级单次 `danger-full-access` 提权审批守住 profile 写入；Pi CLI 明确声明**不靠工具审批建安全边界**，安全靠 OS/容器/微虚拟机隔离与项目 `/trust` 门控（[`packages/coding-agent/docs/security.md`](../../packages/coding-agent/docs/security.md)）；Pi Roam 则靠每次实时校验 Chord 能力授权 `Work on This device` 与 `scope: "main"` 限流，源码直白注明“有该角色就有那台机器的 shell”。

---

## 深水区：Pi 两代实现、闭环图解、AX 机制、社区实践与 DIY 配方

### 一、Pi CLI 的自扩展底座：不靠切模式，靠“默认就能自查 + 零仪式落盘”

Pi 官方把自扩展当成产品的一等用法：根 [`README.md`](../../README.md) 直接写 *"Ask Pi to build what you want, or install a package that does it your way."*（[E214](../_evidence/render.md#e214)），[`packages/coding-agent/docs/extensions.md`](../../packages/coding-agent/docs/extensions.md) 首行即声明 `> Pi can create extensions. Ask it to build one for your use case.`（[E215](../_evidence/render.md#e215)）。

支撑这句话落地的，是默认会话自带的三根支柱：

1. **常驻轻量 `<docs>` 主题地图 + 随包全量文档与活例**
   - [`packages/coding-agent/src/core/system-prompt.ts`](../../packages/coding-agent/src/core/system-prompt.ts) 在默认系统提示词里直接生成 `<docs>` 分段，通过 [`packages/coding-agent/src/config.ts`](../../packages/coding-agent/src/config.ts) 的 `getReadmePath()`、`getDocsPath()`、`getExamplesPath()` 注入本机真实路径（兼容源码 checkout、npm 全局安装与独立二进制），给出 13 个主题路由，并明令改 harness 前先通读相关文档、示例与交叉引用（[E216](../_evidence/render.md#e216)、[E217](../_evidence/render.md#e217)）。
   - `packages/coding-agent/package.json` 的 `files` 字段显式打包 `docs`（43 篇 `.md`）、`examples`（其中 `examples/extensions/` 含 78 个可运行扩展，带按场景索引的 `README.md`）与 `schemas`（[E218](../_evidence/render.md#e218)）。模型不需要联网、也不需要克隆 `pi-mono`，直接调用 `read` 即可把真实可跑的扩展当模板。
   - 这条闭环的静态/动态机制细节已分述于 [`04_root_entry_doc_design/`](../04_root_entry_doc_design/answer.md) 与 [`05_root_entry_doc_navigation/`](../05_root_entry_doc_navigation/answer.md)。

2. **零编译 `jiti` 运行时 + 虚拟模块/别名注入**
   - 写一个 Pi 扩展不需要 `package.json`、不需要 `tsconfig.json`、不需要打包构建：单个导出默认工厂函数的 `.ts` 文件即可直接加载。
   - [`packages/coding-agent/src/core/extensions/loader.ts`](../../packages/coding-agent/src/core/extensions/loader.ts) 自动把 `@earendil-works/pi-coding-agent`、`@earendil-works/pi-agent-core`、`@earendil-works/pi-tui`、`@earendil-works/pi-ai`（含兼容视图）以及 `typebox` 映射到宿主内建入口（独立二进制下改走 `VIRTUAL_MODULES`）（[E219](../_evidence/render.md#e219)）。这大幅压低了模型生成脚手架时在依赖安装和构建配置上踩坑的概率。

3. **原地 `/reload` 热重载 + 可选的 Agent 自触发重载模式**
   - 把文件放进 `~/.pi/agent/extensions/`（全局）或 `.pi/extensions/`（项目本地，需 `/trust`）后，人工敲 `/reload` 即可热重载且保留当前会话上下文（详见 [`10_getting_started_first_extension/part-a-dev-loop.md`](../10_getting_started_first_extension/part-a-dev-loop.md)）。
   - 如果想让 Agent 写完扩展后**自己触发热重载**，官方示例 [`packages/coding-agent/examples/extensions/reload-runtime.ts`](../../packages/coding-agent/examples/extensions/reload-runtime.ts) 演示了安全模式：暴露 `reload_runtime` 工具（工具拿不到 `ExtensionCommandContext`，且运行中不能原地 reload），工具只置标并返回 `terminate: true` 结束本轮，再由 `agent_settled` 钩子在空闲态派发 `/reload-runtime` 完成重载（[E220](../_evidence/render.md#e220)）。

---

### 二、Pi Roam（`apps/roam`）：已长出完整的 L1–L4 类 Creator 闭环

Pi 仓库里的主力多端产品 Pi Roam（`apps/roam`，`@earendil-works/pi-roam`：server + per-session worker + React/Elanor web page，跑在 Chord 与 Durable 上）彻底打破了“单 `.ts` 文件就能写完插件”的前提。此时单靠 CLI 式静态 `<docs>` 指针已经不够，因此 Pi Roam 正面补齐了四层自开发底座：

![Pi Roam Agent 自开发闭环图](figures/pi-roam-agent-dev-loop.svg)

1. **L1 · 缓存稳定的 `identity` 提示段（对应 DSH `harness-dev-context`）**
   - [`apps/roam/plugins/docs/identity-section.ts`](../../apps/roam/plugins/docs/identity-section.ts) 在每次请求注入极短的 `identity` 段，说明 Agent 身份、所在宿主与 `pi:pi-roam` 入口；只有当会话持有 `Work on This device` 且 `pi__docs__tools__read` 可调时，才追加本机源码与类型声明路径（`plugins/`、`src/api/`、`src/web/`、Chord/Durable/pi-ai `.d.ts` 与 `chordDocs`）（[E224](../_evidence/render.md#e224)）。
   - 文本只随权限变化，冷 worker 尚未发布 holding 时保留上次文本，避免抖动破坏 provider prompt cache。

2. **L2 · 实时读盘 `pi.docs` + `pi:writing-plugins` + 活体参考仓（对应 DSH `dsh-doc`）**
   - [`apps/roam/plugins/docs/README.md`](../../apps/roam/plugins/docs/README.md) 注册 `pi__docs__tools__list({ prefix? })` 与 `pi__docs__tools__read({ doc, section?, part?, outline?, page? })`：**每次调用直接读盘、零缓存、新增/修改文档免 apply 立即可见**，单篇上限 1 MiB；大部头文档（`pi:target-api`、`pi:things`、`pi:sessions`）强制按节读取，防止一次性撑爆上下文（[E225](../_evidence/render.md#e225)）。
   - [`apps/roam/docs/README.md`](../../apps/roam/docs/README.md) 维持按任务路由的阅读表（含 Token 预算 `bytes / 3.5`、`recipes.md` 拷贝配方与 Skip 列表）（[E222](../_evidence/render.md#e222)）。
   - 新增 [`apps/roam/docs/writing-plugins.md`](../../apps/roam/docs/writing-plugins.md) 串起独立插件仓的完整旅程，配套每次 Pi Roam 变更都会回归测试的 `apps/roam/examples/hello/` 参考仓与离线静态校验命令 `pi-roam plugin check`（[E228](../_evidence/render.md#e228)）。

3. **L3 · 构建期 `HostExports` 校验 + 浏览器 `pageErrors` 回流**
   - Chord 新增 **`HostExports`**（[`packages/chord/src/node/plugins/host-exports.ts`](../../packages/chord/src/node/plugins/host-exports.ts)）：插件构建期静态校验 ES 模块对宿主包的命名导入，缺导出直接以 `file:line:column` 失败，不再等到运行时报错（[E227](../_evidence/render.md#e227)）。
   - [`apps/roam/plugins/control/agent-plugins.ts`](../../apps/roam/plugins/control/agent-plugins.ts) 让 `apply()` 的回执直接附带受影响插件的 `pageErrors` 计数，并提供 **`pi__control__plugins__errors({ plugin? })`** 让 Agent 主动读回浏览器最新报错，形成“改代码 → 热重载 → 读前端报错 → 再修”的闭环（[E227](../_evidence/render.md#e227)）。

4. **L4 · 「Developing Pi Roam in Pi Roam」与 13 个控制工具**
   - [`apps/roam/plugins/control/tool-names.ts`](../../apps/roam/plugins/control/tool-names.ts) 与 [`apps/roam/plugins/control/worker.ts`](../../apps/roam/plugins/control/worker.ts) 在 code mode 命名空间 `pi__control__plugins` 下暴露 **13 个工具**（[E223](../_evidence/render.md#e223)、[E226](../_evidence/render.md#e226)）：
     - 开发闭环核心：`new`（调用 `makeAndInstall()` 脚手架生成独立插件仓库并挂为 folder source）、`apply`（三端热重载，失败留旧码并返回 `restartNeeded` 与 `pageErrors`；自身被重载则返回 `{ kind: "replaced" }`）、`errors`（读取浏览器端最新报错）、`restart`（`scope: "main"` + `replay: "safe"`，借助 `api.memo()` 记录重启前启动时间戳，supervisor 重启后 Durable 自动重放、会话不中断原地续跑）；
     - 生命周期与配置：`list`、`switch`、`config`、`sources`、`install`、`remove`、`update`、`retry`、`check_updates`。其中 Chord `fetchPlugin` 支持 `maxUnpackedBytes` 在解压前拦截超大 npm 包（防 zip-bomb）（[E228](../_evidence/render.md#e228)）。
   - **防自杀分工（Inside vs Beside）**：改插件和页面时坐 **Inside**（dev Pi 内部会话）；改底座 `src/` 时明确要求坐 **Beside**（用另一套稳定 Pi 实例驱动），避免改崩底座把负责修复的会话一起带走（[E222](../_evidence/render.md#e222)）。

---

### 三、DSH Creator vs Pi CLI vs Pi Roam（`apps/roam`）逐层对照

| 维度 | DSH Creator（`cordis` 预设） | Pi CLI（`packages/coding-agent`） | Pi Roam（`apps/roam`） |
|---|---|---|---|
| **L1 触发与缓存** | 独立 preset（相对 Standard 5 处 YAML 差分：`excludedSkills` 去噪 + `harness-dev-context` 拆动态路径保 KV-Cache） | 无独立模式；默认即极简 4 工具裸核，`<docs>` 注入本机路径（兼顾源码/npm/独立二进制） | 缓存稳定的 `identity` 段：仅在持有 `Work on This device` 且 docs 可读时注入本机源码与 `.d.ts` 路径 |
| **L2 知识与脚手架** | `dsh-doc`（17 篇 `references` + 2 套脚手架模板 + `app.asar` 读取避坑） | 随包 43 篇 `docs/` + 78 个可运行 `examples/extensions/` | `pi.docs`（`list`/`read` 实时读盘、零缓存、大文档强制分节读）+ `pi:writing-plugins` + `examples/hello` + `pi-roam plugin check` |
| **L3 契约与自省** | **强**：`cordis_inspect`（10 Provider + 1.64 MB 编译期 AST 目录，受 CI freshness 门禁保护） | **弱**：无活体自省工具，靠 `read` 静态文档与 `.d.ts`；新增 `directCallError` 指引误直调 | **强（务实路线）**：`list`/`sources`/`config` 活体状态 + Chord `HostExports` 静态导出校验 + `errors` 读回浏览器 `pageErrors` |
| **L4 落盘与安全** | `plugin_manager` 8 种操作每次强制单次 `danger-full-access` 提权审批 + 后台 `validateGeneratedBundle()` | 单 `.ts` 免编译（`jiti`）+ `/reload`（可选 `reload-runtime.ts`）；靠 `/trust` + OS/容器隔离（[E221](../_evidence/render.md#e221)） | **13 个控制工具**（`new`/`install`/`apply`/`switch`/`errors`/`restart` 等）+ `maxUnpackedBytes`；每次查 `Work on This device`，**无逐次弹窗** |
| **核心取舍一句话** | 宿主重投入四层底座 + 离线 AST 目录 + 强审批，换高命中率与受控落盘 | 把插件压到最轻，换零脚手架门槛与极低常驻上下文税 | 补齐四层闭环，但用实时读盘 + 静态导出校验 + 报错回流代替离线 AST 目录，用能力授权代替逐次弹窗 |

---

### 四、番外：关于「AX（Agent Experience）」，Pi 里有哪些真东西？

先核对硬事实：全仓正文与三套语料里**搜不到 `AX` 或 `agent experience` 这个术语**。Pi 团队不爱造新词，但把 AX 背后的工程本质做进了很多具体细节里——**让 Agent 少猜、少撞墙、报错可读、省上下文、保缓存**：

| AX 原则 | Pi 仓库里的真实机制 |
|---|---|
| **显式否定提示（防幻觉）** | `CODEMODE_DESCRIPTION` 明示沙箱无 Node/浏览器 API（无 `process`、`require`、`fs`、`fetch`、timers），防止模型反复写错脚本（[E229](../_evidence/render.md#e229)） |
| **可执行的错误指引（防盲重试）** | `AgentLoopConfig.missingToolError`、`ToolDefinition.directCallError` 与 Durable 的 `scriptOnlyHint()`：当模型直接调了仅限 code mode 的工具时，不再只回 `Tool not found`，而是提示改写为 `await tools.X(args)`（[E229](../_evidence/render.md#e229)） |
| **上下文预算硬护栏** | `DOCS_INSTRUCTIONS` 明文标注 *"Under code mode's 400 characters, past which it drops them"*（[E225](../_evidence/render.md#e225)）；`apps/roam/docs/README.md` 用 Token 预算和 Skip 清单挡住无关长文档；`pi:target-api` 等强制分节读 |
| **消除诱导模型犯错的输入噪音** | `@` 文件补全改为插入纯路径（不带 `@`），因为模型会把 `@` 原样抄进工具路径；`read` 在图片结果里带回文件名，让多图读取后模型分得清哪张图来自哪个文件 |
| **缓存稳定性优先** | `identity` 提示段仅在权限集合变化时改字，避免每次请求打碎 KV-Cache（[E224](../_evidence/render.md#e224)）；`pi__docs__tools` 每次直读磁盘但不塞常驻系统提示 |
| **用对照评测验证文档增益** | `packages/evals` 用 `without_docs` vs `with_docs` Docker 对照组实测文档对真实 Agent 完成率的增益，而不是凭感觉写散文 |

---

### 五、社区里的近似 Practice（如何把“让 Pi CLI 造插件”做准）

Pi CLI 社区没有等官方出 Creator 模式，而是演化出了三条相互补位的实战路线（部分一手来源见 [`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md)）：

1. **“自扩展优先于装包”的第一原则（Armin Ronacher / `mitsuhiko`）**
   - 遇到缺失工作流时，不先去装重型社区包，而是直接让 Pi 针对当前项目现写一个轻量单文件扩展或用完即弃的 skill（典型案例如 `/answer`、`/todos`、利用会话树分叉做独立上下文评审的 `/review`、`/control`、自造 CDP 浏览器 skill），把常驻工具预算压到极低。
2. **外挂“源锚定”的自查与扩展生成 Skill（社区版 `dsh-doc`）**
   - **`romiluz13/pi-agent-skills`**：11 个面向“Pi 自己怎么用”的专题 skill，强制所有引用锚定到 `pi-mono` 真实路径、断链即验证失败并配 evals——本质上就是社区用 skill 补出了 DSH `dsh-doc` 的“查证顺序 + 防幻觉”层。
   - **`creating-pi-extensions` / `Dwsy/pi-extensions-skill` 等扩展构建 skill**：把 Pi 扩展生命周期、TUI 组件模式、常见反模式打包成按需加载的 `SKILL.md`，让模型在动手写扩展前先加载结构化检查清单，而不是盲翻 3,400 行参考手册。
3. **确定性门禁替代长散文（DX > 长 Prompt）**
   - 呼应作者 Mario Zechner“用检查钩子逼模型自己修，不往上下文灌无关诊断”的立场：写完扩展后立刻跑类型检查、`packages/coding-agent/test/suite/harness.ts` + faux provider 离线单测，以及 `pi --no-extensions -e ./my-ext.ts --mode json -p "..."` 实测事件流，让真实报错替代人工长提示词兜底（完整测试套路见 [`10_getting_started_first_extension/engineering-and-testing.md`](../10_getting_started_first_extension/engineering-and-testing.md)）。
   - 本仓根目录另已沉淀 [`_pi_extension_agent_ready_development/`](../../_pi_extension_agent_ready_development/README.md)（四卷独立扩展仓 Agent-ready 开发语料 + 零依赖 `verify.mjs` 门禁），本身就是可直接喂给 coding agent 的外部扩展开发知识底座。

---

### 六、给 Pi CLI 补齐「类 Creator 体验」的最简 DIY 三件套

如果你想在日常 Pi CLI 里获得接近 DSH Creator 与 Pi Roam 的高命中率与半自动闭环，不需要改 Pi 源码，组合下面三件即可：

1. **知识层（补 L2）**：在 `~/.pi/agent/skills/` 放一份短小（< 5KB）的 `pi-extension-creator/SKILL.md`，只写四件事：
   - 查证顺序：先按诉求性质对照 [`10_getting_started_first_extension/answer.md`](../10_getting_started_first_extension/answer.md) 选型 → 用 `read` 查本机 `<docs>` 指向的 `examples/extensions/` 对应活例 → 再查 `docs/extensions.md` 对应小节；
   - 硬红线：用 `typebox` 导入 `Type`；动态 prompt 走 `event.systemPromptOptions.sections` 不整段覆写；跨分支状态在 `session_start` 与 `session_tree` 同扫 `getBranch()`；长资源放 `session_start`/`session_shutdown`；TUI 下禁 `console.log`；
   - 落盘位置：草稿先测 `pi --no-extensions -e ./my-ext.ts`，定型再进 `.pi/extensions/` 或 `~/.pi/agent/extensions/`；
   - 验收定义：必须跑通 `tsc` / `--mode json -p` 或 faux harness 单测，不得只吐代码。
2. **闭环层（补 L4 热重载）**：在需要频繁自迭代的开发环境里按需挂载官方示例 [`packages/coding-agent/examples/extensions/reload-runtime.ts`](../../packages/coding-agent/examples/extensions/reload-runtime.ts)（`pi -e ...`），让 Agent 改完扩展能通过 `reload_runtime` 工具安全触发空闲态重载。
3. **隔离层（补安全边界）**：涉及让 Agent 大幅自写扩展或自动执行命令时，按 [`packages/coding-agent/docs/containerization.md`](../../packages/coding-agent/docs/containerization.md) 放进容器、VM 或 Gondolin 微虚拟机里跑，不把“盯着 Agent 改代码”误当安全边界。

---

## 关联研究

- 静态与动态自描述地图：[`04_root_entry_doc_design/`](../04_root_entry_doc_design/answer.md)、[`05_root_entry_doc_navigation/`](../05_root_entry_doc_navigation/answer.md)
- Pi vs DSH 架构分水岭：[`06_pi_vs_dsh/`](../06_pi_vs_dsh/answer.md)
- 社区实战与自扩展案例：[`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md)
- 第一个扩展与测试门禁：[`10_getting_started_first_extension/`](../10_getting_started_first_extension/answer.md)
- 独立扩展仓 Agent-ready 语料：[`_pi_extension_agent_ready_development/`](../../_pi_extension_agent_ready_development/README.md)
- 姊妹篇（对标 DSH 录制快照）：[`13_recorded_session_snapshots/`](../13_recorded_session_snapshots/answer.md)

# 答案：Pi CLI 把默认会话做成零仪式自扩展底座，`apps/p4` 已长出类 Creator 闭环，社区用源锚定 Skill 与门禁补齐短板

## 先说核心直觉的落差

刚看完 DSH 的 Creator 模式，很容易觉得“Pi 缺少一个专门开发插件的模式”。把两代 Pi 源码和 DSH 摊开对照，真相更细：

- **Pi CLI（`packages/coding-agent`）没有独立 Creator 预设，也没有活体自省工具（无 `cordis_inspect` 等价物）**，但它把“让 Agent 写扩展改造自己”直接做进了默认会话：`<docs>` 随包地图 + 78 个可运行活例 + `jiti` 零编译单文件 + `/reload` 热重载。
- **Pi 下一代应用 `apps/p4`（Chord + Durable）一旦进入多端复杂宿主，立刻长出了和 DSH Creator 高度同构的自开发闭环**：任务路由阅读地图（含 Token 预算与 `recipes.md`）+ 内置控制插件暴露的 `pi__control__plugins__apply` / `restart` 活体应用与断点续跑工具。
- **两边的根分歧不是“有没有自扩展意识”，而是“把复杂度和正确性押在插件变轻，还是押在宿主造探查/审批基建”**。

## 核心判断与边界

- **为什么 Pi CLI 不单开 Creator 模式**：DSH Creator 相对 Standard 的一大核心改动是**做减法**（`excludedSkills` 屏蔽日常消费推荐卡、摘掉 `tool-document`）。Pi CLI 默认就是极简裸核（默认 4 工具、极短系统提示），本身没有消费级卡片噪音，因此无需单独切换去噪模式。
- **Pi CLI 赢在插件极轻，输在没有活体契约探查与权威安装回执**：单 `.ts` 文件免编译即可运行，78 个真实示例可供模型直接 `read` 照抄；但没有像 `cordis_inspect` 那样的编译期 AST 契约目录，也没有 `plugin_manager` 的乐观锁补丁和 `applied`/`restart-required` 权威状态机。
- **`apps/p4` 证明复杂宿主绕不开显式自开发基建**：当插件拆成 server / worker / page 三端后，单靠“读 docs + 人工 `/reload`”已不够用；`apps/p4` 补上了任务级阅读路径（[`apps/p4/docs/README.md`](../../apps/p4/docs/README.md)）、三端热应用回执与 Durable replay-safe 重启（[`apps/p4/plugins/control/worker.ts`](../../apps/p4/plugins/control/worker.ts)）。
- **安全模型完全分道扬镳**：DSH 用工具级单次 `danger-full-access` 提权审批守住 profile 写入；Pi CLI 明确声明**不靠工具审批建安全边界**，安全靠 OS/容器/微虚拟机隔离与项目 `/trust` 门控（[`packages/coding-agent/docs/security.md`](../../packages/coding-agent/docs/security.md)），`apps/p4` 则靠 Chord 能力授权 `Work on This device` 与 `scope: "main"` 限流。

---

## 深水区：Pi 两代实现、三方对照、社区实践与落地配方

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

### 二、`apps/p4` 的演进：当宿主变复杂，Pi 自己也长出了类 Creator 闭环

Pi 仓库里的下一代应用 `apps/p4`（server + per-session worker + React/Elanor web page，跑在 Chord 与 Durable 上）打破了“单 `.ts` 文件就能写完插件”的前提。此时单靠 CLI 式的静态 `<docs>` 指针已经撑不住，于是 `apps/p4` 演化出两套和 DSH Creator 高度对应的基础设施：

1. **任务级强约束知识地图（对应 DSH `dsh-doc` + 渐进披露预算）**
   - [`apps/p4/docs/README.md`](../../apps/p4/docs/README.md) 直接把文档地图写成“按任务行进的阅读契约”：每种开发任务（写一个 Kind、改表迁移、加 Agent 工具、做页面视图、写 App 等）都精确列出必读文档、**Token 预算**（`bytes / 3.5`）、对应 [`apps/p4/docs/recipes.md`](../../apps/p4/docs/recipes.md) 里可直接拷贝的验证配方标题、参考源码文件路径与显式 **Skip 列表**，并明令禁止通读大部头规范（`target-api.md`、`things-decisions.md`、Chord 设计文档、Durable 规范）（[E222](../_evidence/render.md#e222)）。

2. **「Developing p4 in p4」：内置控制插件的活体热应用与断点续跑重启**
   - [`apps/p4/docs/developing.md`](../../apps/p4/docs/developing.md) 给出的核心工作流是：起一个从本地 checkout 运行的 dev Pi，在其内部的会话里直接修改同一份 checkout，再由 Agent 调用内置控制插件 [`apps/p4/plugins/control/worker.ts`](../../apps/p4/plugins/control/worker.ts) 挂载在 code mode 下的两个工具（均需 `Work on This device` 授权）（[E222](../_evidence/render.md#e222)、[E223](../_evidence/render.md#e223)）：
     - **`pi__control__plugins__apply`**：统一走底座的 apply 路径，构建并向 server、所有运行中 worker（含当前会话自身）及已打开页面热重载变更插件；返回结构化 `ApplyToolAnswer`（`{ kind: "applied", plugins, record }` 或控制插件自身重载时的 `{ kind: "replaced" }`），构建失败时把旧代码留在原位不伤其余部分，并逐行回报 `file:line:column: text` 错误；若改到了底座文件，明确返回 `restartNeeded` 清单。
     - **`pi__control__plugins__restart`**：仅对主代理开放（`scope: "main"`，禁止子代理重启服务器），带 `replay: "safe"` 幂等标记——请求重启前先通过 `api.memo()` 记住当前服务器启动时间；supervisor 重启服务器并重建 worker 后，Durable 自动重放该调用，发现服务器启动时间已更新即直接返回 `{ restarted: true }`，**当前会话不中断、原地续跑**。
   - **防自杀分工（Inside vs Beside）**：改插件和页面时坐 **Inside**（dev Pi 内部会话，反馈最快）；改底座 `src/` 时明确要求坐 **Beside**（用另一套稳定 Pi 实例驱动 `apply --pi dev` / `restart --pi dev`），避免改崩底座把负责修复的会话一起带走。

---

### 三、DSH Creator vs Pi CLI vs Pi `apps/p4` 逐层对照

| 维度 | DSH Creator（`cordis` 预设） | Pi CLI（`packages/coding-agent`） | Pi `apps/p4`（Developing in p4） |
|---|---|---|---|
| **触发方式与去噪** | 独立模式（相对 Standard 仅 5 处 YAML 差分：`+53B` 人设、`excludedSkills` 去消费卡片、去 `tool-document`、开 `tool-plugin-market` + 前端 4 处直达入口） | 无独立模式；默认即极简 4 工具裸核，无消费级技能噪音，直接对话造扩展 | 项目 Instructions 注入自开发循环说明 + 区分 `Inside` / `Beside` 两种坐姿 |
| **静态知识底座** | 随包按需技能 `dsh-doc`（约 4.9KB 入口 + 17 篇 `references` + 2 套脚手架模板，专门处理桌面端 `app.asar` 读文件陷阱） | `<docs>` 主题地图 + 随包 43 篇 `docs/` + 78 个可运行 `examples/extensions/`（`config.ts` 适配源码/npm/独立二进制） | `apps/p4/docs/README.md` 任务路由表 + Token 预算 + `recipes.md` 拷贝配方 + 显式 Skip 清单 |
| **活体契约探查** | **强**：`cordis_inspect`（Host/Client 共 10 Provider + 1.64 MB 编译期 AST 目录，受 CI freshness 门禁保护，零漂移） | **无**：全靠 `read` 静态 `docs/` 与 `examples/`（无运行时 API/Slot 探查工具，无文档新鲜度门禁） | **中**：通过 `apply` 结构化回执暴露构建/重载/需重启文件；无全量只读 AST 目录工具 |
| **构建与热生效闭环** | `plugin_manager` 事务写入 profile 补丁（乐观锁 + 文件锁）+ 权威 `application` 回执（`applied` / `restart-required` / `overridden` / `failed`） | 单 `.ts` 免编译（`jiti` + 虚拟模块别名）+ 落盘目录 + `/reload`（可挂 `reload-runtime.ts` 让 Agent 自触发） | `pi__control__plugins__apply` 三端热重载（失败保留旧版）+ `restart` Durable 断点续跑 |
| **权限与安全闸门** | `plugin_manager` 8 种操作每次强制单次 `danger-full-access` 提权审批；后台自动造包另经 `validateGeneratedBundle()` 独立校验 | **无工具级审批**；明确安全边界在 OS/容器/微虚拟机隔离 + 项目首次加载的 `/trust` 门控（[E221](../_evidence/render.md#e221)） | Chord 能力授权 `Work on This device` + `scope: "main"` 禁子代理重启 + supervisor 守护 |
| **核心取舍一句话** | 宿主重投入四层底座，换取复杂多端生态下的**高命中率与受控落盘** | 把插件本身压到最轻，换取**零脚手架门槛与极低常驻上下文税** | 多端复杂度上升后，在保留极简核心纪律的同时补齐**任务地图 + 原子回执** |

---

### 四、四处关键落差：哪些该向 DSH 学，哪些不必搬？

结合 [`06_pi_vs_dsh/answer.md`](../06_pi_vs_dsh/answer.md) 的判断，DSH Creator 的四层机制对 Pi 生态并不是全盘照抄的关系：

1. **最值得借给 Pi CLI 的：源锚定按需 Skill（对应 DSH L2 `dsh-doc`）+ 查证纪律**
   - Pi CLI 的 `docs/extensions.md` 单篇超过 3,400 行（约 160KB），模型直接整篇读既吃上下文又容易抓不住“现代写法 vs 遗留兼容写法”（例如 `typebox` 导入、`systemPromptOptions.sections` 增量注入、`session_start` + `session_tree` 同扫 `getBranch()`、`agent_settled` 替代 `agent_end`）。把这套“避坑与决策路由”收成一份 4KB 左右的按需 Skill，回报最高。
2. **中长期值得补的：轻量只读自省与契约防漂移（对应 DSH L3 `cordis_inspect` 的精简版）**
   - Pi CLI 只有一个集中式的 `ExtensionAPI` 接口，体量远小于 DSH 的 139 个 Host Service + 152 个 UI Slot，不需要 1.64 MB 的重型目录；但在扩展仓或重度个人配置里，做一个小型只读工具或脚本导出当前已加载扩展、已注册工具/命令/快捷键与 `ExtensionAPI` 真实 `.d.ts` 摘要，能显著降低模型凭旧版本记忆编造 API 的概率。
3. **不该盲搬进 Pi CLI 核心的：独立 Creator 模式与工具级单次提权弹窗**
   - Pi CLI 本身没有消费级推荐卡片噪音，另切模式只是增加状态切换心智；而工具级审批弹窗与 Pi “YOLO + 容器/微虚拟机隔离”的安全观正交（[`packages/coding-agent/docs/security.md`](../../packages/coding-agent/docs/security.md) 明确指出盯着 transcript 或人工确认不能构成安全边界）。

---

### 五、社区里的近似 Practice（如何把“让 Pi 造插件”做准）

Pi 社区没有等官方出 Creator 模式，而是演化出了三条相互补位的实战路线（部分一手来源见 [`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md)）：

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

如果你想在日常 Pi CLI 里获得接近 DSH Creator 的高命中率与半自动闭环，不需要改 Pi 源码，组合下面三件即可：

1. **知识层（补 DSH L2）**：在 `~/.pi/agent/skills/` 放一份短小（< 5KB）的 `pi-extension-creator/SKILL.md`，只写四件事：
   - 查证顺序：先按诉求性质对照 [`10_getting_started_first_extension/answer.md`](../10_getting_started_first_extension/answer.md) 选型 → 用 `read` 查本机 `<docs>` 指向的 `examples/extensions/` 对应活例 → 再查 `docs/extensions.md` 对应小节；
   - 硬红线：用 `typebox` 导入 `Type`；动态 prompt 走 `event.systemPromptOptions.sections` 不整段覆写；跨分支状态在 `session_start` 与 `session_tree` 同扫 `getBranch()`；长资源放 `session_start`/`session_shutdown`；TUI 下禁 `console.log`；
   - 落盘位置：草稿先测 `pi --no-extensions -e ./my-ext.ts`，定型再进 `.pi/extensions/` 或 `~/.pi/agent/extensions/`；
   - 验收定义：必须跑通 `tsc` / `--mode json -p` 或 faux harness 单测，不得只吐代码。
2. **闭环层（补 DSH L4 热重载）**：在需要频繁自迭代的开发环境里按需挂载官方示例 [`packages/coding-agent/examples/extensions/reload-runtime.ts`](../../packages/coding-agent/examples/extensions/reload-runtime.ts)（`pi -e ...`），让 Agent 改完扩展能通过 `reload_runtime` 工具安全触发空闲态重载。
3. **隔离层（补安全边界）**：涉及让 Agent 大幅自写扩展或自动执行命令时，按 [`packages/coding-agent/docs/containerization.md`](../../packages/coding-agent/docs/containerization.md) 放进容器、VM 或 Gondolin 微虚拟机里跑，不把“盯着 Agent 改代码”误当安全边界。

---

## 关联研究

- 静态与动态自描述地图：[`04_root_entry_doc_design/`](../04_root_entry_doc_design/answer.md)、[`05_root_entry_doc_navigation/`](../05_root_entry_doc_navigation/answer.md)
- Pi vs DSH 架构分水岭：[`06_pi_vs_dsh/`](../06_pi_vs_dsh/answer.md)
- 社区实战与自扩展案例：[`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md)
- 第一个扩展与测试门禁：[`10_getting_started_first_extension/`](../10_getting_started_first_extension/answer.md)
- 独立扩展仓 Agent-ready 语料：[`_pi_extension_agent_ready_development/`](../../_pi_extension_agent_ready_development/README.md)
- 姊妹篇（对标 DSH 录制快照）：[`13_recorded_session_snapshots/`](../13_recorded_session_snapshots/answer.md)

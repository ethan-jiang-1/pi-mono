# composition/ — Pi 的组装哲学与通用配置框架

读完机制分析仍然卡在同一步：拿到一个新项目，到底该往 `~/.pi/agent/`、`.pi/`、`AGENTS.md` 还是扩展里放东西？配置放早了白烧常驻 token、跨项目污染上下文；放晚了又要在每个会话里反复纠正同一个错误。本维度把前面机制维度的事实收束成一套可操作的**配置决策系统**，先定哲学与加载顺序，再按“不痛不加”逐层接线。

![composition/ 语料全景地图](figures/composition-overview.svg)

### 先记住四个核心判断

- **最小是范围纪律，不是缺功能**：能靠 `AGENTS.md`、prompt template、skill 或扩展解决的事，不往 core 里堆；越靠外的层，升级与跨项目成本越低。
- **三层加载链决定“为什么没生效”**：配置没出现，通常不是语法错，而是项目 `.pi/` 没过 project trust、覆盖键属于 global-only，或被 CLI 参数盖掉。
- **扩展有两条正交坐标系**：轴 1–7（`10a`–`10g`）是在单进程 `ExtensionAPI` 上挂能力，轴 8（`10i`，Chord v2）是把同一 feature 拆到不同 host 进程。
- **MCP 与 codemode 已内置**：不要沿用“Pi 没有内置 MCP”的旧印象；默认 `codemode` 暴露（`inlineBudget: 0`）把“工具可用”和“schema 塞爆 prompt”拆开。

## 深水区：目录总览、阅读路径与内置 MCP 坐标

> 本维度与 [`agent/`](../agent/)（机制解剖）、[`harness/`](../harness/)（平台评价）、[`extensions/`](../extensions/)（扩充思路）、[`integration/`](../integration/)（外部嵌入）、[`architecture-next/`](../architecture-next/)（Chord v2 / Durable / p4 演进）、[`_change_log/`](../_change_log/)（版本追踪）并列。全库基线声明见 [`_digested/README.md`](../README.md)。
>
> 它的主题不是“怎么运转”，而是“运转起来之后，作为用户应该怎么理解和配置它”。

## 这是什么

已有的机制与评价维度说明 Pi **作为项目**的内在质量：

| 维度 | 回答的问题 |
|---|---|
| `agent/` | Agent 循环怎么跑？消息、工具、扩展怎么进入循环？ |
| `harness/` | 它作为开源 harness 结构优不优秀、好不好扩展、自描述够不够？ |
| `extensions/` | 核有多小？扩充靠哪几条轴？怎么拼才安全？ |
| `integration/` | 别的宿主怎么把 pi 接进去？ |

但还有一个问题没被上述任何一个单独回答：

> **我已经理解了 pi 的设计，拿到一个新项目，我应该怎么配置它？每层放什么？什么决定加不加？**

这就是 `composition/` 回答的问题。它把前几个维度的机制事实消化成一个人可以操作的**配置决策系统**。

## 文档总览

这个目录的文件按“先理解再操作”的顺序组织，不是按字母。

### 第一部分：哲学基础（理解 pi 的根）

| 文件 | 回答的问题 | 对应已有维度 |
|---|---|---|
| [1_core_philosophy.md](1_core_philosophy.md) | Pi 的核心设计哲学是什么？少掉的功能是被动缺失还是主动跳过？ | harness/03, extensions/01 |
| [15_pi_philosophy_evidence_map.md](15_pi_philosophy_evidence_map.md) | Pi 的原生理念主张分别由哪些一手来源和消化材料支撑？哪些是事实、解释或推测？ | README、harness/01/03/04/05、integration |

### 第二部分：配置加载链（pi 发现配置的机制）

| 文件 | 回答的问题 | 对应已有维度 |
|---|---|---|
| [2_config_loading_chain.md](2_config_loading_chain.md) | 全局层、项目层、CLI 层三层如何叠加？`settings.json` / `mcp.json` / `keybindings.json` / `themes/` / `packages` 与 project trust 如何工作？ | harness/04/4.4 |
| [3_global_layer.md](3_global_layer.md) | `~/.pi/agent/` 放什么？哪些东西应该全局装、哪些不应该？ | 04_local_audit 实证 |
| [4_project_layer.md](4_project_layer.md) | `.pi/` 目录怎么组织？每个子目录干什么？ | 本仓库 `.pi/` 实例分析 |

### 第三部分：配置单元（每类配置逐个深挖）

| 篇号 | 文件 | 回答的问题 |
|---|---|---|
| 5 | [5_agents_md.md](5_agents_md.md) | `AGENTS.md` 的设计艺术：放什么、不放什么、多长、覆盖机制 |
| 6 | [6_prompt_templates.md](6_prompt_templates.md) | Prompt template 的格式、参数系统、什么时候用、token 成本 |
| 7 | [7_skills.md](7_skills.md) | Skill 的格式、与 prompt template 的区别（按需加载 vs 触发展开）、跨 harness 共享 |
| 8 | [8_settings_json.md](8_settings_json.md) | `settings.json` 真实键名、默认值、五份官方 JSON Schema 与 `mcp.json` 分工 |
| 9 | [9_session_and_file_ui.md](9_session_and_file_ui.md) | Pi 的“文件即 UI”哲学：`PLAN.md`、`TODO.md`、`PROGRESS.md` 与会话文件 UI 面 |

### 第四部分：Extension 八条轴（可定制性的完整边界）

八条轴的全部文档在 [`10_extension_axes/`](10_extension_axes/README.md) 子目录（轴 1–7 为单进程 `ExtensionAPI` 能力轴，轴 8 为 Chord v2 进程/环境轴）。

| 篇号 | 文件 | 轴 |
|---|---|---|
| 10 | [10_extension_axes/README.md](10_extension_axes/README.md) | 八条轴总览——轴 1–7 如何组合、与轴 8（Chord v2）的关系 |
| 10a | [10_extension_axes/10a_commands.md](10_extension_axes/10a_commands.md) | 轴 1：注册 `/command` |
| 10b | [10_extension_axes/10b_event_hooks.md](10_extension_axes/10b_event_hooks.md) | 轴 2：挂事件钩子（**41** 个事件的分类、使用场景、安全模型） |
| 10c | [10_extension_axes/10c_shortcuts.md](10_extension_axes/10c_shortcuts.md) | 轴 3：快捷键与 `keybindings.json` |
| 10d | [10_extension_axes/10d_toolset_switching.md](10_extension_axes/10d_toolset_switching.md) | 轴 4：运行时切换工具集、五种 `ToolExposure`、`codemode` 与 `pendingNamespaces` |
| 10e | [10_extension_axes/10e_ui_injection.md](10_extension_axes/10e_ui_injection.md) | 轴 5：注入/修改 TUI（widget、status、custom/overlay、自定义编辑器与渲染器） |
| 10f | [10_extension_axes/10f_persistence.md](10_extension_axes/10f_persistence.md) | 轴 6：会话分支持久化（`appendEntry`、`appendUsage`） |
| 10g | [10_extension_axes/10g_providers.md](10_extension_axes/10g_providers.md) | 轴 7：注册模型提供商（`rank`/`label`、`pi-schema`）、虚拟模型与 MCP 服务器 |
| 10h | [10_extension_axes/10h_combinatorics.md](10_extension_axes/10h_combinatorics.md) | 组合使用：单文件多轴案例与 `apps/roam` 多宿主插件对照 |
| 10i | [10_extension_axes/10i_process_axis.md](10_extension_axes/10i_process_axis.md) | 轴 8：进程 / 环境轴（Chord v2、`chord.plugins`、store schema v4 / link protocol v5、`apps/roam`） |

### 第五部分：决策框架（每层加不加的判断方法）

五层决策框架的全部文档在 [`11_decision_framework/`](11_decision_framework/README.md) 子目录。

| 篇号 | 文件 | 回答的问题 |
|---|---|---|
| 11 | [11_decision_framework/README.md](11_decision_framework/README.md) | 五层递进框架总览 + 完整决策树 |
| 11a | [11_decision_framework/11a_layer0_bare.md](11_decision_framework/11a_layer0_bare.md) | 层 0：裸运行——什么时候裸 pi 就够了，什么信号说明不够了 |
| 11b | [11_decision_framework/11b_layer1_project_facts.md](11_decision_framework/11b_layer1_project_facts.md) | 层 1：`AGENTS.md` 项目常识 |
| 11c | [11_decision_framework/11c_layer2_workflow.md](11_decision_framework/11c_layer2_workflow.md) | 层 2：Prompt template 固定工作流 |
| 11d | [11_decision_framework/11d_layer3_runtime.md](11_decision_framework/11d_layer3_runtime.md) | 层 3：Extensions / packages 运行时能力 |
| 11e | [11_decision_framework/11e_layer4_personal_rules.md](11_decision_framework/11e_layer4_personal_rules.md) | 层 4：全局 `AGENTS.md` 个人纪律 |

### 第六部分：边界与审计

| 篇号 | 文件 | 回答的问题 |
|---|---|---|
| 12 | [12_security_boundaries.md](12_security_boundaries.md) | YOLO 默认 → 工具白名单 / `--no-mcp` → bwrap / Gondolin / 容器 → 专用 VM：隔离策略与选择 |
| 13 | [13_token_budget_audit.md](13_token_budget_audit.md) | 配置层、8 个内置工具、`codemode.inlineBudget`、MCP 暴露档位与 `cacheWarming: "idle"` 的成本审计 |
| 14 | [14_community_patterns.md](14_community_patterns.md) | 社区验证的配置模式：讨论优先、`.scratch/` + `n2c:`、自扩展优先、DX > AGENTS.md |

### 附录

| 文件 | 回答的问题 |
|---|---|
| [A_migration_from_other_harness.md](A_migration_from_other_harness.md) | 从 Claude Code / Codex 迁到 pi 的配置映射 |
| [B_package_selection_guide.md](B_package_selection_guide.md) | 包生态的选定方法：token 价审计、活跃度判断、资源过滤与 cherry-pick |
| [C_faq_07_index.md](C_faq_07_index.md) | 本篇与 `_faq_on_digested/07_pi_usage_scenarios/` 的对应关系 |

## 与其它维度的关系

| 维度 | 本质 | 本维度的关系 |
|---|---|---|
| `harness/03-Discipline/3.1_core_minimal.md` | core-minimal 纪律分析 | 本维度 1 篇以此为起点 |
| `harness/01-Architecture/1.2_single_injection.md` | 统一注入点取舍分析 | 本维度 10 篇以此为技术基础 |
| `harness/04-Self-Description/4.4_context_layers.md` | 上下文分层加载 | 本维度 2 篇三层加载链以此为机制依据 |
| `extensions/01-Core/1.2_skipped_features.md` | plan-mode / subagent 故意跳过分析 | 本维度 1 篇“不替你决定工作流”以此为例证 |
| `agent/01-Anatomy/1.4_Extension_System.md` | 扩展系统运转机制 | 本维度 10 篇引用其机制，聚焦用户决策 |
| `architecture-next/chord.md` | Chord v2 运行时解剖 | 本维度 10i 篇以此为轴 8 依据 |
| `harness/02-Boundaries/` | 四类边界 | 本维度 12 篇安全边界以此为锚 |
| `_faq_on_digested/07_pi_usage_scenarios/` | 基于消化的 pi 用法场景问答 | 本维度 C 篇列出对应 |

## 阅读路径

**第一次接触 pi 的人**：1 → 2 → 5 → 6 → 7 → 8 → 11（五层框架总览）→ 11a（决定要不要配）

**已经用了 pi 但想优化的人**：5（`AGENTS.md` 体检）→ 9（文件即 UI 重新理解）→ 13（token 审计与 MCP/codemode 预算）→ 11 系列（按当前痛点进入）

**想自己写扩展或插件的人**：10 系列（10b 的 41 事件与 10h 组合模式必读；构建多端应用时再读 10i）

**从 CC / Codex 迁移过来的人**：A → 1（先理解哲学差异再动手）→ 11 系列

## 写作定调

- `composition/` 是 `_digested/` 里唯一不以“机制分析”为主、而以“用户决策”为主的维度；所有建议都锚定到真实源码与官方参考文档。
- 每篇默认结构：用户问题 → 设计约束链 → 决策空间 → 锚点 → 最小例证。
- 不重复其它维度的机制细节，通过相对链接与锚点引用。

## 内置 MCP 坐标与剩余缺口

旧版常将“无内置 MCP、只能依赖第三方 `pi-mcp-adapter`”列为缺口。现在 **MCP 已由官方内置包 `packages/mcp`（`@earendil-works/pi-mcp`）与内置扩展 `builtin:mcp` 直接支持**：

- 配置文件为 `~/.pi/agent/mcp.json`（全局）与 `.pi/mcp.json`（受 project trust 保护），支持 `$schema: https://pi.dev/schemas/mcp.schema.json`、stdio 与 streamable HTTP、OAuth（Client ID Metadata Document / DCR）、`protocol: "2026-07-28"` 无状态修订版。
- 交互命令 `/mcp`、离线 CLI `pi mcp add/remove/list/login/logout`、单次禁用开关 `--no-mcp`，默认暴露档位为 `codemode`（`codemode.inlineBudget: 0`），按需配合 `deferred` / `tool_search` 与 `direct` 控制 token 预算（见 [8_settings_json.md](8_settings_json.md)、[10d_toolset_switching.md](10_extension_axes/10d_toolset_switching.md)、[13_token_budget_audit.md](13_token_budget_audit.md)）。
- 第三方扩展（如 `pi-mcp-adapter`）现为**可选替换方案**：任意扩展只要注册了 `/mcp`，可替换的 `builtin:mcp` 会自动让位；也可用 `pi config` 或 `"extensions": ["-builtin:mcp"]` 关闭内置实现。

当前真正尚未收敛的配置缺口：

| 缺口 | 原因 | 优先级 |
|---|---|---|
| Pi 社区发行版（oh-my-pi / lazypi）与本框架的兼容性 | 需要更多社区实证 | 中 |
| 编译/文档生成等 CI 集成配置 | 有场景但未收敛成决策树 CI 子分支 | 低 |
| 跨用户/跨团队的共享配置治理模式 | 缺少足够公开实践样本 | 低 |

## 建立时间

2026-09-03 创建，并持续对齐至仓库当前基线。

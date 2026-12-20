# 答案：Pi 静态层没画的地图，运行时把它组装并走完

## 先说你一定会碰到的困惑

既然 [`04_root_entry_doc_design`](../04_root_entry_doc_design/answer.md) 说 Pi 在静态层几乎没画全局地图，那模型跑起来以后是怎么知道自己有哪些规则、哪些随包文档、哪些 skill 的？又怎么保证上下文不被 43 篇文档撑爆、或者承诺调用一个其实已被隐藏的工具？

答案在 `buildSystemPromptSections()` 与 `AgentSession._preparePromptAndToolLoadout()`：Pi 把“按图索骥”拆成了**注入（push）增量补丁、按需拉取（pull）、以及回收与三态闸门（recycle & gate）**三段流水线。

![Pi 根入口文档与上下文的运行时动态消费流水线](figures/dynamic-doc-consumption.svg)

## 核心判断与边界

- **注入（push）与增量补丁**：`buildSystemPromptSections()` 把系统提示词拼成有序、可独立替换的 XML 分段（无标签 `preamble` + `<tools>`、`<rules>`、`<docs>`、`<addendum>`、`<project_context>`、`<skills>`、`<model>`、`<cwd>` 及自定义分段）。项目上下文（`AGENTS.override.md` / `AGENTS.md` / `CLAUDE.md`）由 `resource-loader.ts` 向上遍历并直接**推**进 `<project_context>`，不是模型自己去找；每次请求前由 `diffSystemPromptSections()` 计算增量补丁，仅在分段变化时发出新的 `SystemMessage` 以保住 prompt cache。
- **导航（pull）**：不直接塞进 prompt 的正文（43 篇随包 `docs/*.md`、`examples/` 与各 `SKILL.md`）由模型按 `<docs>` 主题地图和 `<skills>` 目录按需**拉**取。
- **回收与闸门（recycle & gate）**：上下文超预算由 `packages/coding-agent/src/core/compaction/` 压缩回收；`<tools>`/`<rules>` 受 `hiddenTools` 过滤；`<skills>` 受文件读取工具闸门控制（`read` → `bash` → `indirect`，全不可达时整段不生成）。
- **失效边界**：传入 `forceSystemPrompt` 会使系统提示词整体退化为不透明纯文本，失去分段增量能力；传入 `customPrompt` 则省略 `<tools>`、`<rules>` 与 `<docs>`。

> 下面是 10 个 XML 分段的完整组装表、向上遍历防重规则、`read`/`bash`/`indirect` 闸门源码及静态层/运行时层逐项映射。

---

## 深水区：XML 分段、拉取机制与三态闸门

## 一、三个机制各管一段

### 1. 注入（push）：结构化 XML 分段与增量 diff

`packages/coding-agent/src/core/system-prompt.ts` 暴露三层函数：`buildSystemPromptSections()`（生成分段映射）、`buildSystemPromptState()`（处理 `forceSystemPrompt` 透传或结构化分段）、`buildSystemPrompt()`（经 `getSystemMessageText()` 渲染文本）。

除无标签的 `preamble` 外，其余每一段都以 `<section>\n...\n</section>` 包裹，便于会话中途按分段名精准替换：

| 分段 | 组装来源 | 性质与触发条件 |
|---|---|---|
| `preamble`（无标签） | 默认写死身份句：`"You are a coding assistant running inside pi, a coding agent harness. Help users inspect files, run commands, and modify code."`（或由 `customPrompt` 覆盖） | 始终存在（若设 `forceSystemPrompt` 则整体退化为不透明纯文本 `content`，不产出 `sections`） |
| `<tools>` | 从 `declaredTools`（即 `selectedTools` 剔除 `hiddenTools` 后）里筛选带非空 `toolSnippets[name]` 的工具，末尾附 `Additional tools may be available.` | **动态聚合**；传 `customPrompt` 时省略 |
| `<rules>` | `buildRules()` 合并：无 `grep`/`find`/`ls` 时对 `bash`/`powershell` 的条件文件操作准则 + `declaredTools` 各工具的 `toolGuidelines` + `promptGuidelines` + 固定准则（简明回答、明确展示文件路径） | **动态聚合**；传 `customPrompt` 时省略 |
| `<docs>` | 主题到随包路径映射（`getReadmePath()`、`getDocsPath()`、`getExamplesPath()`），注明仅在用户询问 harness 自身时读取，覆盖 extensions、themes、skills、prompt templates、TUI、keybindings、SDK、custom providers、models、packages、env vars、MCP（`docs/mcp.md`）、codemode 与非 LLM 模型（`docs/codemode.md`） | 静态映射，指向本机随包路径；传 `customPrompt` 时省略 |
| `<addendum>` | `appendSystemPrompt`（来自用户/扩展追加提示词） | 非空时生成 |
| `<project_context>` | `renderProjectContext()` 将每个上下文文件包成 `<project_instructions path="...">...</project_instructions>` | 由 `resource-loader.ts` 的 `loadProjectContextFiles()` **推**入 |
| `<skills>` | `formatSkillsForPrompt(skills, skillFileReadTool)` 输出说明句与 `<available_skills>` XML 列表（排除 `disableModelInvocation: true`） | 受文件读取工具闸门控制且存在可见 skill 时生成 |
| `<model>` | `renderModel(model)` → `"You are powered by the model <name> (id: <id>, provider: <provider>)."`（`name === id` 时省去 `id`） | 每次请求前按当前模型刷新，随模型切换自动更新（防止 Qwen4 等模型因不知自身身份而跳过推理） |
| `<cwd>` | 规范化后的当前工作目录（反斜杠转 `/`） | 始终存在 |
| 自定义 `<name>` | `options.sections`（名称须匹配 `/^[a-z][a-z0-9_-]*$/` 且不可为 `preamble`） | 扩展注入自定义分段 |

**注入时机与增量更新**（`packages/coding-agent/src/core/agent-session.ts`）：

- `AgentSession._rebuildSystemPrompt()` 收集工具 snippets/guidelines、已加载 skills、上下文文件与当前模型，构建 `_baseSystemPromptOptions`。
- 每次准备发请求前，`_preparePromptAndToolLoadout()` 同步最新工具 loadout（含 `_hiddenDeclarations` → `options.hiddenTools`）与最新模型（`this._promptModel()` → `options.model`），再调用 `diffSystemPromptSections(previous, current)` 与 transcript 当前重放出的分段（`getCurrentSystemMessage(messages)?.sections`）做差。
- 只有当某个分段新增、修改或被删除（置 `null`）时，才生成一条 `{ role: "system", content: "", sections }` 增量消息，避免无变更时破坏前序 prompt cache。

**项目上下文的向上遍历规则**（`packages/coding-agent/src/core/resource-loader.ts`）：

- `loadProjectContextFiles()` 先查全局 `<agentDir>`，再从 `cwd` 逐级向上走到文件系统根目录。
- 每个目录按 `["AGENTS.override.md", "AGENTS.md", "AGENTS.MD", "CLAUDE.md", "CLAUDE.MD"]` 优先顺序取第一个命中文件（`loadContextFileFromDir()`）。
- 通过真实路径（`getResourcePathKey`）去重；若处于嵌套 linked git worktree 中，`findShadowedContextFile()` 会屏蔽主仓库根目录的同名上下文文件，避免同一仓库规则被重复注入两份。

### 2. 导航（pull）：模型按地图与目录按需拉取正文

注入进 system prompt 的只有轻量"索引"（路径地图与 skill 元数据），正文留在磁盘上按需拉取：

- **随包 docs 正文**：`<docs>` 明确要求先按 `Additional docs` / `Examples` 根路径解析相对路径（不要当成当前工作目录），且"仅当用户问及 harness 自身时再读"，并在修改 harness 前通读相关文档及交叉引用。因为 `packages/coding-agent/package.json` 把 `docs`、`examples` 打进了包，本机始终可读。
- **skill 正文**：`<skills>` 仅列出 `<name>`、`<description>`、`<location>`，模型判断任务匹配后再读取 `SKILL.md` 全文，并将相对路径按 `SKILL.md` 所在目录解析为绝对路径。
- **工具自述无需拉取**：工具的 `promptSnippet` 与 `promptGuidelines` 挂在工具定义本体上，由 `buildSystemPromptSections()` 直接聚合进 `<tools>` 与 `<rules>`，与实际声明给模型的工具集同源。

### 3. 回收与闸门（recycle & gate）

- **上下文回收（Compaction）**：手动 `/compact` 或自动阈值/溢出触发，由 `packages/coding-agent/src/core/compaction/`（`compaction.ts`、`branch-summarization.ts`、`utils.ts`）执行上下文压缩与分支摘要（`packages/durable` 运行时另在 `packages/durable/src/harness/compaction.ts` 提供独立实现）。
- **Skills 读取闸门（`read` / `bash` / `indirect` 三态）**：`packages/coding-agent/src/core/system-prompt.ts` 不再只认 `read`，而是按两层检测：
  ```ts
  const readers = ["read", "bash"] as const;
  const skillFileReadTool =
    readers.find((tool) => declaredTools.includes(tool)) ??
    (readers.some((tool) => selectedTools.includes(tool)) ? "indirect" : undefined);
  ```
  - `read` 在 `declaredTools` 中 → 提示 `"Use the read tool to load a skill's file..."`。
  - `read` 不在、`bash` 在 `declaredTools` 中 → 提示 `"Use bash to load a skill's file..."`。
  - 两者均被放进 `hiddenTools`（不在 `declaredTools`），但仍留在 `selectedTools` 中（例如可通过 `codemode` 等包装工具间接调用） → 传入 `"indirect"`，保留 `<skills>` 但给出中性提示 `"Load a skill's file when the task matches its description."`，不点名不可直调的工具。
  - 两者均不在 `selectedTools` 中 → `skillFileReadTool` 为 `undefined`，`<skills>` 整段不生成，不向模型做出读不到的空承诺。
- **工具与 `hiddenTools` 闸门**：被 `prepareLoadout` 隐藏声明的工具进入 `hiddenTools`，从 `declaredTools` 中剔除，因此不会出现在 `<tools>` 与 `<rules>` 中；未提供 `promptSnippet` 的工具即使在 `declaredTools` 中也不列进 `<tools>`（仍可按工具 schema 调用）。

---

## 二、静态层（04）与运行时层（05）的对应

| 04 静态层现状 | 05 运行时补齐机制 |
|---|---|
| `docs/`、`examples/` 随 `coding-agent` 包分发 | `<docs>` 地图经 `getDocsPath()` / `getExamplesPath()` 指向本机随包路径，模型按需拉取 |
| 无根 `architecture.md` | `<docs>` 按主题路由（13 个主题入口，含 MCP 与 codemode） |
| 无根 `CLAUDE.md` symlink | `resource-loader.ts` 同目录依次查找 `AGENTS.override.md` / `AGENTS.md` / `CLAUDE.md` 并向上遍历推入 `<project_context>` |
| 工具定义携带 `promptSnippet` / `promptGuidelines` | `<tools>` 与 `<rules>` 按 `declaredTools` 同源动态聚合，且随 `hiddenTools` 同步收窄 |
| `SKILL.md` 散落在用户/项目/包目录 | `skills.ts` 汇总为 `<skills>` 目录，受 `read`/`bash`/`indirect` 闸门保护 |
| 静态层无字数预算 | `packages/coding-agent/src/core/compaction/` 按阈值/溢出压缩，配合 `diffSystemPromptSections()` 分段增量补丁控开销 |

**总结对比**：DSH 把地图画在静态层、由运行时严格校验和消费；Pi 把静态层压到最轻（只保证 docs 随包可达与规则文件按约定命名），把真正的地图组装、模型身份同步、工具/skill 闸门与上下文回收全部收口在运行时系统提示词流水线里。

---

## 引用

- 源码：`packages/coding-agent/src/core/system-prompt.ts` — `buildSystemPromptSections()`、`buildSystemPromptState()`、`buildSystemPrompt()`、`diffSystemPromptSections()`、`buildRules()`、`renderModel()`、`renderProjectContext()`
- 源码：`packages/coding-agent/src/core/agent-session.ts` — `_rebuildSystemPrompt()`、`_preparePromptAndToolLoadout()`
- 源码：`packages/coding-agent/src/core/resource-loader.ts` — `loadProjectContextFiles()`、`loadContextFileFromDir()`、`findShadowedContextFile()`
- 源码：`packages/coding-agent/src/core/skills.ts` — `formatSkillsForPrompt()`、`loadSkills()`
- 源码：`packages/coding-agent/src/core/compaction/` — `compaction.ts`、`branch-summarization.ts`、`utils.ts`
- `_digested/`：[harness/04-Self-Description/4.1_system_prompt_self.md](../../_digested/harness/04-Self-Description/4.1_system_prompt_self.md)、[4.2_tool_prompt_contract.md](../../_digested/harness/04-Self-Description/4.2_tool_prompt_contract.md)、[agent/04-Harness/4.2_Skills.md](../../_digested/agent/04-Harness/4.2_Skills.md)
- 静态设计（另一半）：[`04_root_entry_doc_design`](../04_root_entry_doc_design/answer.md)

---

## 版本史

- **v0.85.1**：`buildSystemPrompt()` 直接拼装纯文本系统提示词；skills 闸门仅检查 `read` 工具；compaction 实现曾位于已删除的 `packages/agent/src/harness/` 目录。
- **v1.0.0–v1.4.0**：重塑为 `buildSystemPromptSections()` / `buildSystemPromptState()` 结构化 XML 分段与 `diffSystemPromptSections()` 增量补丁；`<docs>` 新增 `docs/mcp.md` 与 `docs/codemode.md`；compaction 收敛到 `packages/coding-agent/src/core/compaction/`（durable 侧独立保留 `packages/durable/src/harness/compaction.ts`）；新增 `hiddenTools` 与 `AGENTS.override.md` / worktree 上下文防重。
- **v1.9.0–v1.10**：新增 `<model>` 系统提示词分段并随模型切换自动更新；skills 读取闸门扩展为 `read` / `bash` / `indirect`（适配隐藏底层工具但可经 codemode 间接访问的场景）。

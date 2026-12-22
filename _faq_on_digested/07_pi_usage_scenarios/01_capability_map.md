# 篇一：“能力有限”是默认值差异，不是能力差异

## 先说一个常被混为一谈的问题

很多人把「刚装完 pi 看起来什么都没有」直接等价为「pi 能力上限低」。其实这里混进了两个独立变量：**默认注入的能力宽度**（pi 确实刻意收窄）与**可达的能力上限**（AGENTS.md / prompt templates / skills / extensions / packages 五条生长线全通）。

Claude Code / Codex 把 to-do、plan mode、subagent、hooks、权限弹窗、MCP 默认开启；pi 只激活 4 个核心工具与极简提示词，除 `v1.0.0` 基线起内置的按需 MCP（`builtin:mcp`，未配置不占用工具声明）外，其余全部留成生长口。

![Pi 能力地图：极简默认核、四种交互轨与可扩展生长口](figures/usage-capability-map.svg)

## 三条核心判断与边界

- **16 条官方最佳实践逐条有解**：CC 官方 16 条建议里，过半在 pi 中形态不变或更贴近 Unix（`-p`、`--mode json/rpc`、`/tree`），其余通过文件（`PLAN.md`、`TODO.md`）、工具白名单（`--tools`）或社区包等价承接。
- **真正买不到的只有主动放弃的两项**：一是产品化的逐条审批弹窗（pi 视为 security theater，只给隔离方案）；二是官方托管的 subagent / 团队编排与云端会话。此外官方 IDE 插件与“零配置即合理”的新手默认值也不是 pi 的目标路线。
- **远端执行与 MCP 正向底座收敛**：`builtin:mcp` 默认 `codemode` + `tool_search` 延迟暴露；`@earendil-works/pi-env` 为 Durable 宿主提供远端 SSH + Rust daemon 执行，而终端用户的默认启动面依然极简。

> 下面是官方哲学对照表、CC 16 条最佳实践全量映射表、真差距清单与 2026-09 增补 / 远端执行说明。

---

## 深水区：哲学对照、16 条全量映射与真差距

## 一句话

Claude Code / Codex 把一整套工作流设施（to-do、plan mode、subagent、hooks、权限弹窗、MCP）**默认注入**给你；pi 把核心收在最小默认集（4 个激活工具 + 极简提示词），除 `v1.0.0` 基线起内置的按需 MCP（`builtin:mcp`，未配置不占用工具声明）外，其余能力全部留成生长口（AGENTS.md、skills、prompt templates、extensions、packages）。你在 CC 里"白拿"的每一样，在 pi 里都有对应物——只是要么换了形态（文件 / 扩展 / 包），要么需要按需配置一次。

## 两边的官方哲学对照

| | Claude Code | Codex | pi |
|---|---|---|---|
| 自我定位 | "agentic coding environment,不是 chatbot" | coding agent(本地 + 云) | "expert coding assistant",极简 harness |
| 指导文件 | CLAUDE.md(`/init` 生成) | AGENTS.md | AGENTS.md(兼容读 CLAUDE.md) |
| 权限模型 | permission prompts + allowlist | sandbox 三档 + approval policy | **YOLO 默认,全权** |
| 默认设施 | to-dos、plan mode、subagents、hooks、skills、MCP | plans、sandbox、skills、MCP | 默认激活 4 个工具：`read`/`bash`/`edit`/`write`；内置 MCP（`builtin:mcp`）按需接入，默认 `codemode` 暴露不污染工具声明 |
| 设计哲学 | 平台:功能进产品,默认开启 | 平台 | "if I don't need it, it won't be built",能力长在扩展/包上 |

pi 侧出处:Mario 的早期设计博文（极简系统提示 <1000 token、四工具论、YOLO 默认、明确不做 to-do/plan mode/subagent/background bash；MCP 最初亦在排除清单中，后自 `v1.0.0` 基线起以按需加载 + `codemode` 暴露方式官方内置）。CC 侧出处:官方 best practices 页。

pi 默认工具集的源码核对：`packages/coding-agent/docs/quickstart.md` 说明默认只向模型暴露 4 个工具（`read`/`bash`/`edit`/`write`，Windows 下为 `powershell`），只读工具 `grep`/`find`/`ls` 需通过 `--tools` 显式加；全部 8 个内置工具定义在 `packages/coding-agent/src/core/tools/index.ts`。

## 映射表:CC 官方最佳实践 → pi 等价物

把 [CC Best practices](https://www.anthropic.com/engineering/claude-code-best-practices) 的建议逐条过:

| # | CC 最佳实践(官方原文) | pi 等价物 | 形态变化 |
|---|---|---|---|
| 1 | 给可验证回路(test/build/screenshot),否则"你就是验证循环" | 相同:AGENTS.md 写明检查命令,YOLO 模式下 pi 自己迭代跑到绿 | 无变化(纯 prompt 层) |
| 2 | Explore → plan → code → commit 四段式 | 无内置 plan mode:① 只读探索 `pi --tools read,grep,find,ls`;② 计划落盘 `PLAN.md`(可跨会话、可进 git、可手改);③ 要交互式计划 UI 就装 plan-mode(example 扩展)或 plannotator 包 | 模式开关 → 文件 + 工具白名单 |
| 3 | prompt 给具体上下文(文件/样例模式/约束) | 相同且更强:`@file` 直接附文件(含图片),`!command` 把命令输出发给模型(`!!` 只跑不发) | 无变化 |
| 4 | 写好 CLAUDE.md(短;命令/风格/工作流;臃肿会被忽略) | 写好 AGENTS.md:pi 启动时读全局 + 父目录链 + 当前目录的 `AGENTS.md` **或** `CLAUDE.md`,目录可用 `AGENTS.override.md` 覆盖 | 换文件名,原则照抄 |
| 5 | 权限管理(allowlist / 逐条审批) | 默认没有审批弹窗;替代:`--tools`/`-xt` 工具白名单、容器化(`docs/containerization.md`:Docker / gondolin micro-VM)、permission-gate 类包 | 产品功能 → 配置 + 扩展 + 隔离 |
| 6 | hooks(事件钩子) | extensions：`on()` 事件系统（`packages/coding-agent/src/core/extensions/types.ts` 中 `ExtensionAPI.on()` 共 41 个事件重载） | 换 API |
| 7 | skills | skills:实现 Agent Skills 标准,`/skill:name` 调用;**可直接挂载 `~/.claude/skills`、`~/.codex/skills` 复用别家 skill** | 几乎无变化,生态互通 |
| 8 | subagents(调查/审查用) | 无内置:pi-subagents(362.5K/月)、@tintinweb/pi-subagents、pi-background-tasks 等包;或 tmux 多会话手动编排 | 内置 → 包 |
| 9 | MCP | **自 `v1.0.0` 基线起已内置**：`packages/mcp`（`@earendil-works/pi-mcp`）+ 内置扩展 `builtin:mcp`，支持 `mcp.json`（用户级 `~/.pi/agent/mcp.json` 与项目级 `.pi/mcp.json`）、`/mcp`、`pi mcp` 子命令、`--no-mcp`、stdio/Streamable HTTP 及 MCP `2026-07-28` 无状态修订，默认 `codemode` 暴露（搭配 `tool_search` 延迟发现）避免工具声明膨胀；仍可选装 `pi-mcp-adapter` 注册 `/mcp` 替换内置实现，或按"CLI over MCP"直接用 CLI/脚本 | 内置（按需暴露）或可选替换包 |
| 10 | 内置 to-dos | 明确不做:推荐 `TODO.md` 文件(模型可读写、你可见);要 UI 装 @juicesharp/rpiv-todo(98.9K/月) | 内置 → 文件/包 |
| 11 | headless:`claude -p` + `--output-format json/stream-json` | `pi -p`(支持 stdin 管道合并进 prompt)、`--mode json`(JSONL 事件流)、`--mode rpc` | 等价,甚至更 Unix |
| 12 | 多会话 + git worktree 并行 | 相同:pi 是普通 CLI,`git worktree` + 多终端各开一个 | 无变化 |
| 13 | writer/reviewer 双会话、adversarial review(新 context 审 diff) | 相同:两个 pi 会话,一个写一个审;新会话无"自恋偏差" | 无变化 |
| 14 | fan-out across files(shell 循环 `-p`) | 相同:`for f in $(cat files.txt); do pi -p "migrate $f"; done` | 无变化 |
| 15 | `/clear` 换任务、防 context 污染、kitchen-sink 会话 | `/new` 换任务;`/compact` 手动压缩;`/fork`、`/clone`、`/tree`(跳回任意历史节点从那里继续)——pi 的会话是树,回溯能力更强 | 等价或更强 |
| 16 | checkpoints / rewind | `/tree` 换分支重写 + git-checkpoint(example 扩展) | 内置 → 会话树 + 扩展 |

证据:pi 侧逐格来自 `packages/coding-agent/docs/`(usage/skills/prompt-templates/json/containerization)与 `examples/extensions/`;CC 侧来自官方 best practices 页;包名与下载量来自 pi.dev/packages 快照(2026-09-02)。

## 映射不上的(真差距)

1. **产品化的逐条审批体验**:CC/Codex 有完整的"每次问你要不要"的产品流程;pi 哲学认为那是 security theater,只提供隔离方案。想要这个体验,pi 不给开箱版本——这是**主动不做**,不是做不了。
2. **官方托管的 subagent / 团队编排 / 云端会话**(CC 的 agents/cloud 系列):pi 没有,只有社区包。
3. **官方 IDE 深度集成**:CC/Codex 有官方 VS Code/JetBrains 插件;pi 的路线是 RPC/SDK 让别人来集成(`_digested/integration/`)。
4. **"零配置即合理"**:CC/Codex 的默认值对新手友好;pi 的默认值对"知道自己要什么"的人友好。零配置的 pi 确实"话少、不管你"——这正是 [06_pi_vs_dsh](../06_pi_vs_dsh/question.md) 说的**默认组合宽度差异**,不是能力上限。

## 小结

"Pi 能力有限"把两个变量混成了一个:**默认注入的能力宽度**(pi 确实窄)和**可达的能力上限**(pi 不窄——AGENTS.md / prompt templates / skills / extensions / packages 五条生长线全通)。CC 官方 16 条主要建议里,过半在 pi 中形态不变或等价,其余有明确的替代物;真正买不到的只有"产品化审批"和"官方托管编排"两样,而这两样恰是 pi 设计上主动放弃的(见 `_digested/extensions/01-Core/1.2_skipped_features.md`)。

## 2026-09 增补

本篇写于深挖之前,三处结论已被 [07_cross_harness.md](07_cross_harness.md) 修正/加固:① CC 现在也官方读取 AGENTS.md,"换文件名"升级为"AGENTS.md 是唯一跨 harness 标准";② CC 新增的验证阶梯(/goal→Stop hook→验证 subagent)在 pi 无内置,但包生态四级全有货(05 篇);③ CC 的 plan 最终也落成 markdown 文件,与 PLAN.md 同构——"模式 → 文件"的形态差正在消失。本篇映射表其余结论经 05/06/07 三篇证据复核后维持。

## 远程执行能力补充（`@earendil-works/pi-env`）

此前远程执行在 pi 侧只有社区扩展形态（`packages/coding-agent/examples/extensions/ssh.ts` 示例、替换 `BashOperations` / `ReadOperations`）。自 `v1.0.3` 引入并随主线锁定版本发布后，官方新增独立包 `@earendil-works/pi-env`（`packages/env`，由 `apps/p2` 与 `apps/roam` 消费）：Durable 宿主可通过 SSH 部署小型 Rust daemon，把 agent 工具的文件操作与命令执行整体搬到远端机器（支持多平台交叉构建），并支持 `pi-env http` 远端 HTTP 代理与 Windows ConPTY；worker、存储与凭据留在本地，由 conformance/differential 合同测试保护语义等价。终端 TUI 用户侧仍保持不变，需要远程执行时走 ssh 扩展。这再次印证了“能力有限是默认值差异”：能力上限持续收拢到官方底座，而普通用户的默认启动面仍保持极简。

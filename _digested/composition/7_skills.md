# 7. Skill 设计

把几十步的领域操作手册直接写进 `AGENTS.md` 会把常驻上下文撑爆；写进 `prompts/` 又必须由用户每次手动敲命令并全量展开。Skill 解决的就是这个两难：**常驻只付索引价，正文与配套脚本按需拉取，并保持跨 harness 可移植**。

- **推送 vs 拉取**：prompt 是用户 `/命令` 推送固定指令；skill 启动只把 `name`/`description` 放进 `<available_skills>`，正文由模型按需 `read` 或用户 `/skill:<name>` 触发。
- **推荐目录 + `SKILL.md` 形态**：可附带 `scripts/`、`references/`、`assets/`；缺少 `description` 不会被加载，加 `disable-model-invocation: true` 可限制仅显式调用。
- **复用优于重造**：既可通过 `npx skills add` 安装，也可在 `settings.json` 直接挂载 `["~/.claude/skills"]` 零拷贝复用。

## 用户问题

Skill 和 prompt template 有什么区别？为什么要有两种东西？什么时候该写 skill 而不是 prompt？

## Skill vs Prompt 的核心区别

| 维度 | Prompt template | Skill |
|---|---|---|
| 发现与注入方式 | 扫描注册为 `/<命令>`，启动时不注入正文 | 启动时仅把 `name`、`description` 与路径加入 `<available_skills>` 目录，正文按需 read |
| 何时占用上下文 | 每次执行 `/<命令>` 时展开为用户输入 | 目录摘要常驻；正文仅在模型决定 `read` 或用户显式执行 `/skill:<name>` 时加载 |
| 调用方式 | `/<命令名> [参数]` | 模型按描述自主 read，或用户用 `/skill:<name> [参数]` 强制加载 |
| 配套资源 | 单份 Markdown 文本 | 推荐目录形态（含 `SKILL.md` 及配套 `scripts/`、`references/`、`assets/`） |
| 文件位置 | `.pi/prompts/`、`~/.pi/agent/prompts/` | `.pi/skills/`、`~/.pi/agent/skills/`、`.agents/skills/`、`~/.agents/skills/` |

**本质区别**：prompt 是用户主动触发的固定指令展开（推送），skill 是带目录索引、可按需加载且可附带参考资料与脚本的领域知识包（拉取 + `/skill:<name>` 显式触发）。

## 什么时候用 skill 而不是 prompt

| 场景 | 用 prompt | 用 skill |
|---|---|---|
| 每次调用必执行的短流程 | 适合（如 `/pr` 审查） | 不够直接（需靠模型发现或 `/skill:`） |
| 密集的分步 checklist 与配套脚本 | 不适合（无配套资源目录） | 适合（按需 read，可附 `references/`、`scripts/`） |
| 跨系统操作清单 | 不适合（每次调用全量注入） | 适合（如 42 步 provider 清单按需读） |
| agent 应根据任务自主判断是否读取 | 不适合 | 适合（模型看 `<available_skills>` 自主决策；也可用 `disable-model-invocation: true` 限制仅显式调用） |
| 跨 harness 共享 | pi 自有模板语法 | 适合（遵循 Agent Skills 规范，可与多 harness 互通） |

## 格式规范

```markdown
---
name: skill-name
description: One line about what this skill does
---

# Skill Title

## Steps

1. Do this
2. Do that
3. Verify with command: `npm run check`

## Rules

- Rule one
- Rule two
```

**关键要求**（见 `packages/coding-agent/docs/skills.md`）：
1. `name` 和 `description` 必填——`description` 出现在 `<available_skills>` 目录里，决定了模型何时考虑加载该 skill；缺少 `description` 或格式损坏的 `SKILL.md` 不会被加载。
2. 推荐采用**目录 + `SKILL.md`**（Agent Skills 可移植标准，可并列放 `scripts/`、`references/`、`assets/`）；Pi 也兼容部分独立 `.md` skill 文件（如本仓库 `.pi/skills/`）。
3. `disable-model-invocation: true` 可把 skill 隐藏出自动模型路由，仅保留 `/skill:<name>` 显式调用；`settings.json` 的 `enableSkillCommands`（默认 `true`）控制是否在交互命令补全中列出 `/skill:<name>`。

## 发现路径

pi 在以下位置扫描 skill（`packages/coding-agent/docs/skills.md`）：

| 位置 | 作用域 |
|---|---|
| `~/.pi/agent/skills/` 与 `~/.agents/skills/` | 全局可用（免 trust） |
| `.pi/skills/` | 项目可用（需 project trust） |
| `.agents/skills/`（从 cwd 向上到仓库根） | 项目可用（需 project trust，Agent Skills 兼容目录） |
| `settings.json` 的 `skills` 数组与 `packages` | 引用任意目录（如 `~/.claude/skills`）或托管 Pi 包 |

**跨 harness 复用**：settings.json 里加 `"skills": ["~/.claude/skills"]`——37 个 Claude Code 技能直接出现在 pi 的技能列表里。

## 覆用别人已有的 skill：有两条路

路径 A：**skills.sh 官方分发**（`_faq_on_digested/07_pi_usage_scenarios/03_starter_kit.md` 第一层）

```bash
npx skills add mattpocock/skills --agent pi -g
```

安装到 `~/.pi/agent/skills/`。290 万+ 安装，内含 tdd、code-review、research、wizard、writing-for-agents 等工程流。

路径 B：**直接挂载 Claude Code/Codex 的技能目录**

```json
{
  "skills": ["~/.claude/skills"]
}
```

零拷贝，现有技能立即出现在 pi 里。这是官方文档写明的做法。

## 什么时候该让 pi 自己写 skill

社区共识（`_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C4 Armin）：

> "If you want the agent to do something that it doesn't do yet, you don't go and download an extension or a skill. You ask the agent to extend itself."

对 pi 说"把我刚才让你做的事写成一个 skill"——pi 会在 `.pi/skills/` 下生成一个 Markdown 文件。不需要手写、不需要搜包。下载只给第三次遇到同样需求时才做的事。

## 锚点

- `packages/coding-agent/docs/skills.md`
- 本仓库 `.pi/skills/add-llm-provider.md`（42 步 checklist 的完整实例）
- `skills.sh` 官方文档（支持 pi 项目路径 `.pi/skills/` 和全局路径 `~/.pi/agent/skills/`）
- `_faq_on_digested/07_pi_usage_scenarios/05_package_ecosystem.md`（技能类包）

## 最小例证

**例证 1（按需不占上下文）**：在 `<available_skills>` 目录里有 10 个 skill，每个 200 行。但 system prompt 只出现每个 skill 的 `name` 和 `description`（共 ~300 token）。真正的 2000 行文本只在 agent 调 read 时才加载。证明按需加载机制。

**例证 2（跨 harness 共享）**：在 settings.json 加 `"skills": ["~/.claude/skills"]` → 启动 pi → `/skill:` 补全出现 Claude Code 的 37 个技能。零拷贝复用。
# 6. Prompt template 设计

高频任务每次都在对话框里手打同一段要求，容易漏步骤；可一旦把条件分支、状态机塞进 `.pi/prompts/*.md`，模板又会沦为难以维护的伪代码。Prompt template 解决的是**低成本固化重复初始指令**，而不是取代编程语言。

- **判据是“第二次说同样的话”**：第三遍起就让 Pi 自己生成 `.pi/prompts/<name>.md`，配好 `description` 和参数占位符（`$1`、`$@`、`$ARGUMENTS`、`${1:-default}`）。
- **零常驻成本，但不承担控制流**：启动时不注入正文，仅在 `/<命令>` 时展开；一旦需要前置抓取、UI 卡片或拦截工具，拆出 extension 配合。
- **约束密度高时可以长**：`/sa`（163 行）之所以合理，是因为每行都是不能踩错的安全红线，且只在调用 `/sa` 时才付费。

## 用户问题

`.pi/prompts/*.md` 注册为 `/命令名`。但它和直接在对话里打"帮我看一下这个 PR"有什么区别？什么时候该用 prompt template、什么时候直接在对话里说就够了？

## 什么时候用

**判据：你第二次说同样的话。**

第一次干一件事（"审查这个 PR"）→ 对话里直接说。
第二次干同类事（又有一个 PR 要审）→ 还是可以对话里说。
第三第四次（每周有 3+ PR 要审）→ 写成 prompt template /`pr`。

社区定调（`_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C4 Armin 的说法）：

> "You don't go and download an extension or a skill. You ask the agent to extend itself."

自扩展优先——让 pi 根据对话历史自己写 prompt template。下载或手写是第三遍才做的事。

## 格式规范

```markdown
---
description: 一句话描述这个命令做什么（推荐填写；省略时 Pi 回退取正文首行非空文本）
argument-hint: "<参数>"
---

固定流程的初始指令。参数用 $ARGUMENTS（全部参数空格拼接）。

支持：
- $1, $2, ... → 位置参数
- $@ 或 $ARGUMENTS → 全部参数，空格分隔
- ${1:-default} / ${@:-default} → 带默认值的参数
- ${@:N} / ${@:N:L} → 从第 N 个参数起的切片
```

**必须遵守的规则**：

1. **推荐写清楚 `description`**：它直接显示在 `/` 命令补全列表中（未写时 Pi 使用首行非空文本作为回退描述）。
2. **prompt template 不是编程语言**。不要在里面写条件分支、不要写循环、不要写递归。如果你需要“如果 A 则做 X，否则做 Y”——应该用 extension，不是 prompt template。
3. **长度不必极简。** prompt template 和 `AGENTS.md` 不同——`AGENTS.md` 每个会话都常驻，prompt template 只在你执行 `/<命令>` 时才展开为输入文本。

## 什么时候应该用 extension 而不是 prompt

| 情况 | 用 prompt | 用 extension |
|---|---|---|
| 只需要一段初始指令 | 适合（够用） | 过重（杀鸡用牛刀） |
| 需要在 agent 开始工作前做点事 | 做不到 | 适合（`before_agent_start` 事件） |
| 需要在 agent 工作后做点事 | 做不到 | 适合（`agent_end` / `agent_settled` 事件） |
| 需要 TUI 显示信息 | 做不到 | 适合（UI widget / status / notify） |
| 需要拦截/修改工具调用 | 做不到 | 适合（`tool_call` / `tool_result` 事件） |
| 需要随会话分支记住状态 | 做不到 | 适合（`appendEntry` + `session_start`） |

**实例**：在 `/pr` 的需求里，给出审查指令是 prompt 的事（`pr.md`），但在执行审查前抓取 PR title/author 并在 TUI 显示 widget 是 extension 的事（`prompt-url-widget.ts`）。两者配合：prompt 给指令，extension 给运行时上下文。

## prompt 和 AGENTS.md 的分界线

| | AGENTS.md | Prompt template |
|---|---------|----------------|
| 注入方式 | 每个会话自动注入 | `/<命令>` 时才注入 |
| 目标 | 陈述事实（项目常识） | 启动流程（固定步骤） |
| token 成本 | 每个会话付 | 每次调用付 |
| 短信号 | 不写会错的事实 | 第二次说同样的话 |

## 实例解剖：`/sa`（163 行）为什么可以这么长

`sa.md`（安全 advisory 发布）是 pi-mono 项目最长的 prompt，163 行。

它的结构：
- input handling（~5 行）：支持 URL、draft 路径、follow-up 指令
- initial advisory workflow（~45 行）：读取 advisory → 独立验证 → 讨论 CVSS → 写 draft → 等人批准
- draft markdown format（~50 行）：完整 frontmatter + body 模板
- apply to GitHub（~30 行）：PATCH API + CVE request
- safety rules（~15 行）：红线（不包含 PoC、不发布、不用浏览器 cookies）

**为什么它可以长**：
- 安全发布涉及大量一次性规则（"不包含 PoC、不发布、不用浏览器 cookies"）
- 每一步如果 agent 做错都有真实后果（发布未确认的安全细节）
- 163 行不是"膨胀"，是"约束密度高"——每行都是 safety rule

**什么情况该拆**：如果 `sa.md` 的某个步骤需要运行时行为（比如"在 TUI 显示 CVSS 评分比较"），那部分应该拆成 extension。

## 锚点

- 本仓库 `.pi/prompts/`（7 个实例：`cl.md`、`deslop.md`、`dup.md`、`is.md`、`pr.md`、`sa.md`、`wr.md`）
- `packages/coding-agent/docs/prompt-templates.md`
- `_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C4（自扩展优先）

## 最小例证

**例证 1（自扩展 prompt）**：对话里对 pi 说“帮我创建一个 prompt template，叫 `/review-pr`，审查当前 git diff 并以 Good/Bad/Ugly/Tests 输出”——pi 会在 `.pi/prompts/<name>.md` 写入带 frontmatter 的模板文件，之后运行 `/reload` 即可生效。

**例证 2（带 `description` 与参数展开）**：参考仓库内的 `.pi/prompts/pr.md`——文件名决定命令名 `/pr`，`description` 显示在 `/` 补全说明里，执行 `/pr <url>` 时占位符自动展开为用户输入进入本轮对话。
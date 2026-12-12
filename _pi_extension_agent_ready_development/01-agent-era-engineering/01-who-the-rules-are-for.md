# 规则的读者变了

## 问题

传统仓库的规则默认读者是人：新同事会读 README，会在群里问「这个能不能这样改」，会记住上周评审里被指出的毛病。agent 三样都没有。它每个会话从零开始，不会记得上一次犯过什么错，也不会主动去问。

## 判断：pi-mono 面向的是 agent 主力，人是问责终点

![踩坑变成持久知识的闭环](./figures/failure-to-rule-loop.svg)

这是本语料综合，依据有五类证据。

### 1. 规则是写给 LLM 习惯的

`AGENTS.md` 的 Code Quality 一节，大部分条目只有在写码者是模型时才有必要写下来：

> No runtime checks of values whose types TypeScript already guarantees (no `typeof`/`instanceof`/`Array.isArray`/shape guards on typed parameters, typed callback results or typed declarations).

> Inline single-line helpers that have only one call site.

> Check node_modules for external API types; don't guess.

> Never compare values by serializing them (`JSON.stringify`, canonical JSON, a joined text key)

——`AGENTS.md`（[E127](../_evidence/render.md#e127)）

人类老手很少需要被告知「别给已经有类型的值再做一遍 `typeof`」。模型会，因为它倾向防御和冗余。这是一份 agent 失败模式的目录：多余的防御、一次性辅助函数、凭记忆猜 API、写出每次比较都分配内存的代码。

Chord 的风格章节更直白：

> No defensive code against broken adapters, callers or our own modules.

规则还约束 agent 的**对话行为**：

> When the user asks a question, answer it first before making edits or running implementation commands.

> When responding to user feedback or an analysis, explicitly say whether you agree or disagree before saying what you changed.

前一条防止 agent 把问句当作命令去改代码；后一条防止 agent 对反馈一律附和。这是对模型行为偏差的直接矫正。

### 2. 踩过的坑被记成表，给下一个 agent 读

`apps/p4/docs/chord-practices.md` 有一节 "Mistakes we made (and the fix)"，一行一个「错误 → 修法」。例如：

| 错误 | 修法 |
|---|---|
| 把一个存储整个暴露为远端契约 | 显式契约加 `forward` |
| 一个插件自建了会话锁，而 Chord 已有 `processLock` | 先查 Chord 是否已有该机制再自建 |

`process.md` 要求：每一步，「一份错误或沉默的指南，在暴露它的那次提交里修复；你犯的错和修法写进 Mistakes we made」。这是**负知识**的持久化：下一个零上下文的 agent 不会靠记忆避开这些坑，只能靠读到它们。

### 3. 并发假设写进了制度

> Multiple pi sessions may be running in this cwd at the same time, each modifying different files.

这句话假设同一目录里同时有多个 agent。它直接导出整套 git 规则：只暂存自己改过的显式路径，禁用 `git add -A`、`git stash`、`git reset --hard`，遇到别人文件里的冲突就停下问。这些规则对单人单分支的传统流程没有意义。

### 4. 入口门是为挡住 agent 的量而设

`CONTRIBUTING.md`（[E127](../_evidence/render.md#e127)）写明新贡献者的 issue 和 PR 默认自动关闭，并解释原因：

> Some are slung at the repository mindlessly via an agent instead of being reviewed and shaped by the person submitting them.

注意方向：agent 既是仓库内部的主力，也是外部维护者注意力的威胁。同一份文件里同时允许用 AI 写代码，又要求「你必须理解你的代码」。

### 5. 输出格式面向人的验收

`AGENTS.md` 规定 agent 解释设计时要用固定结构：

> Explain non-trivial designs and problems as: problem, concrete example or short trace, then solution.

这是在降低**人审阅 agent 产出**的成本。agent 的产出量大，人的读取带宽有限，所以要求先说问题、再给一个具体例子、最后给方案，让人用最少时间判断「对不对」。

![六层知识归属：一条知识该放在哪里](./figures/where-knowledge-lives.svg)

## 人在哪里

人不是缺席，而是换了位置。`apps/p4/docs/process.md` 的 Sign-off 一步要求：

- 推送者发一段短视频或 5 分钟讲解，展示真实代码和涉及的文件，且「假设观众没有源码访问」；
- 实现者必须能回答关于功能和代码的问题；
- 有设备的人在 iOS Safari、Android Firefox、Android Chrome 上手测 UI；
- 整个团队审计并签字。

「agent 不做决定」同样出自 `process.md`：agent 一次只问一个决定，给出问题、例子、选项、推荐，依赖该决定的工作等待答案。

## 对扩展仓作者

- 把仓库根的 `AGENTS.md` 当作「给下一个什么都不知道的 agent 的交接单」来写，只写它每轮必须遵守的短指令。
- 先观察你的 agent 反复犯的错，再把它们写成具体禁令；比泛泛的「写好代码」有效得多。
- 开一张「踩过的坑」表，坑修好时同一次提交里记一行。
- 决定哪些事 agent 必须问人，并写出来。

## 规则也会过期

规则是写给 agent 的代码，也会有维护债。本语料建议为每条规则保留三件事：它防的失败、它的 owner 与适用范围、它何时该删。常驻 `AGENTS.md` 的规则有 token 成本；长尾流程应下沉到 skill 或 prompt，而不是继续堆在入口文件里。规则冲突、或已经不对应真实失败时，应在同一笔改动里删除或改写，而不是叠加一条新禁令。

Pi 没有显式的「规则退休」机制；这里是把它的「Mistakes we made」表与「指南错了同次修」推到规则层，属于**扩展仓建议**，不是主仓制度。

## 限度

- 本页的「agent 主力」是对规则与流程形态的推断。仓库没有统计 agent 与人各写了多少代码，不能据此给出比例。
- `CONTRIBUTING.md` 的门针对的是外部贡献者；内部团队的流程在 `process.md`，两者不是同一套制度。

# 多 agent 并发与决策权

## 问题

两个新问题在单人开发里不存在：

1. 同一个工作树里同时有多个 agent，它们各改各的文件。一次 `git add .`、`git stash` 或 `git reset --hard` 就会吃掉别人的工作。
2. agent 没有权威感。它会在不该决定的地方自作主张，也会在需要判断时一路做下去。

## 一、并发的 git 纪律

![共享目录里被禁止的 git 操作、后果与代替做法](./figures/git-discipline.svg)

`AGENTS.md` 的 Git 一节开头给出前提：

> Multiple pi sessions may be running in this cwd at the same time, each modifying different files. Git operations that touch unstaged, staged, or untracked files outside your own changes will stomp on other sessions' work.

导出的规则：

- 只提交**本会话**改过的文件，显式路径暂存；提交前跑 `git status` 确认（[E013](../_evidence/render.md#e013)）。
- 禁止 `git reset --hard`、`git checkout .`、`git clean -fd`、`git stash`、`git add -A`、`git add .`、`git commit --no-verify`（[E014](../_evidence/render.md#e014)）。
- 冲突若在自己没改过的文件里：中止并问用户。
- 绝不强推；不要在没被要求时提交。
- 评审 PR 时不得 `gh pr checkout` 或切换分支，只用 `gh pr diff`、`git show` 等只读方式。

`apps/roam/docs/process.md` 的 Land 一节把它扩到团队规模：小步直推 main（`git pull --rebase && git push origin HEAD:main`），提交按显式路径、一次一笔改动，提交信息末尾带 issue key 且**不得**使用 `fixes`/`closes` 之类关闭词；根 `AGENTS.md` 的 git 禁令照旧；只有不能分步落地的工作（例如跨 Chord 与 Pi Roam、等 Mario 同意的改动）才用独立 worktree，rebase 频繁、落地后删除（[E139](../_evidence/render.md#e139)）。

这套规则的共性：**让破坏性操作在机制上不可能或需要显式确认**，而不是寄希望于 agent 小心。注意规则文本具体到可以逐条核对，没有「请谨慎使用 git」这类模糊句子。

## 二、谁能决定什么

![谁决定什么与向 Mario 提问的格式](./figures/decision-rights.svg)

`process.md` 的 Who decides 表：

- 你的插件：你自己。
- 别人的插件：和做它的人商量。
- base（含 things layer）与 harness：谁都能改，但推送前要先 ping Mario（改了什么、为什么），并且要过评审。
- API（按 `target-api.md` 的 `/v1*`）与命名、措辞：Mario。
- Chord 与 Durable：动工前要 Mario 同意，bug fix 也一样。

向 Mario 提问的格式是固定的：问题一两句、能说明问题的代码、作为代码的改动、影响谁与代价、推荐；依赖这个答案的工作等待，改变目标的决定写入 `target-api.md`（未建部分标 `(planned)` 与 Linear issue，建成后移除标记），其余决定随代码同提交入文档（[E130](../_evidence/render.md#e130)）。

这个设计的好处是把「agent 想绕过去」的诱惑堵死：缺原语就提问等待，不是在插件里手搓一个（[E140](../_evidence/render.md#e140)）。

## 三、编排规则

当一个 agent 指挥其它 agent 时，规则也有：

> When reviewers (subagents or other sessions) report while others are still reviewing, do not summarize or relay their findings piecemeal. Wait until every report is in, then give one report that covers all of them.

这条是写给**主 agent** 的：它派出评审子 agent 后，必须等齐再汇总，避免用户收到互相矛盾的零碎结论（[E131](../_evidence/render.md#e131)）。

## 四、仓库自带的 agent 行为合同

![is、pr、wr 三份角色合同，github-work 路由，以及 CI 中的执行与交接](./figures/prompt-role-contracts.svg)

`.pi/prompts/` 里的七个提示词给出了具体角色的行为边界。例如 `is.md`：

- 在 CI 下不加 `inprogress` 标签、不指派；
- 不信任 issue 里的分析，独立验证；
- 读相关代码文件「完整，不截断」；
- **只分析和提议，不实现**，除非用户要求（[E093](../_evidence/render.md#e093)）；

`wr.md`：先改 changelog、再发评论（以固定的免责声明行结尾）、再提交、再检查分支，只有在 `main` 才推送。这是「完成一件事」的显式流水线，agent 不必自己发明收尾（[E095](../_evidence/render.md#e095)）。

## 对扩展仓作者

- 在 `AGENTS.md` 里写下并发前提，并据此列出禁用的 git 命令。
- 规定提交范围的做法（显式路径、`--` 之后列路径）。
- 写出「谁拥有什么」，以及 agent 遇到不属于它的文件时的动作（先问 owner、写带代码的提案并等待）。
- 把「必须问人」的情形做成固定格式：问题、能说明问题的代码、改动、影响与代价、推荐。
- 把反复使用的收尾、分析流程写成提示词文件，让行为随仓库版本化。

## 限度

- 并发规则假设「同一台机器的多个会话」。跨机器的并发靠分支与 PR，不在这些规则的覆盖内。
- `APPROVED_CONTRIBUTORS`、Linear 的主题与 backlog 等是 pi-mono 团队自己的基础设施，独立仓可用其它等价物代替。
- 本页的 Pi Roam 规则引自本基线的 `apps/roam/docs/process.md`；较早基线（`v1.8.0`）的版本是「每个包在独立 worktree 里构建」与「The agent never decides」，措辞与默认做法都不同。

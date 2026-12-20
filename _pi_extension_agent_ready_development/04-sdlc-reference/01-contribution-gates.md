# 01 贡献准入：gate 工作流与文档合同

**主仓要求**：本章全部机制只在 pi-mono 内有效。独立扩展仓不因使用 Pi 继承任何准入 gate（见 [08 页](08-applicability-boundary.md)）。

pi-mono 的需求入口是「维护者筛选优先于开放 tracker」：新贡献者的 issue/PR 默认自动关闭，维护者通过特定命令恢复资格。它由两份东西共同构成——`CONTRIBUTING.md` 的文字合同和三个 GitHub Actions 工作流的自动执行。基线与逐条证据见 `../_evidence/render.md`。

## 文档合同：默认关闭与 lgtmi/lgtm

![贡献准入流程：四份模板前置分流、三个 Gate 工作流与标签生命周期](./figures/contribution-gates-flow.svg)

> All issues and PRs from new contributors are auto-closed by default.
>
> Maintainers review auto-closed issues daily and reopen worthwhile ones. Issues that do not meet the quality bar below will not be reopened or receive a reply.
>
> Approval happens through maintainer replies on issues:
>
> - `lgtmi`: your future issues will not be auto-closed
> - `lgtm`: your future issues and PRs will not be auto-closed
>
> The command must be at the start of the reply (optionally after one or more `@username` mentions) or at the end. `lgtmi` does not grant rights to submit PRs. Only `lgtm` grants rights to submit PRs.

[E057](../_evidence/render.md#e057)

语义要点：`lgtmi` 只解锁 issue；`lgtm` 同时解锁 issue 和 PR；命令必须出现在回复开头（可前置 `@username` 提及）或结尾，这是 approve 工作流正则匹配的前提。issue 还有独立的质量门槛（用模板、一屏内、自己口吻、说清影响、表明是否自实现）。

[E058](../_evidence/render.md#e058)

PR 的前置条件（**主仓要求**）：

> Do not open a PR unless you have already been approved by a maintainer using `lgtm` in the command position described above.
>
> Before submitting a PR:
>
> ```bash
> npm run check
> ./test.sh
> ```
>
> Both must pass.
>
> Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.

[E059](../_evidence/render.md#e059)

## 三个 gate 工作流的实际行为

### issue-gate.yml

在 `issues: opened` 触发（也支持手动 `workflow_dispatch` 按 issue 号补跑）。判定顺序：受信 bot（`dependabot[bot]`、`sentry[bot]`、`claude[bot]`）直接放行；协作者权限为 `admin`/`maintain`/`write` 放行；其余非写权限用户提交的 issue 统一先加 `untriaged` 标签，再从**默认分支**读取 `.github/APPROVED_CONTRIBUTORS`——capability 为 `issue` 或 `pr` 的用户保持开启，其余评论说明并以 `not_planned` 关闭（使用 workflow token 关闭不会触发 `remove-labels-on-close.yml`，因此 `untriaged` 会保留等待复审）。

[E060](../_evidence/render.md#e060)

triage 标签的生命周期由 `.github/workflows/issue-triage-labels.yml` 在 `issues` 的 `reopened`/`labeled` 事件上维护：issue 被重开时自动移除 `untriaged` 与 `no-action`；被打上 `no-action` 标签时移除 `untriaged`；被打上领域标签时自动指派负责人（`mcp`、`codemode` 指派 `mitsuhiko`，`durable` 指派 `badlogic`），若此时 issue 处于关闭状态还会自动重开并同步移除 `untriaged` 与 `no-action`（因 workflow token 重开不会再触发 `reopened` 事件）。关闭时的标签清理由独立的 `.github/workflows/remove-labels-on-close.yml` 在 `issues: closed` 上承担，负责摘除 `inprogress` 与 `untriaged`。

[E061](../_evidence/render.md#e061)

### pr-gate.yml

只在 `pull_request_target` 的 `opened` 事件触发。放行条件：受信 bot（`dependabot[bot]`、`sentry[bot]`、`claude[bot]`、`robopipi[bot]`，比 issue-gate 多 `robopipi[bot]`）；`admin`/`maintain`/`write` 协作者；批准文件中 capability **恰为 `pr`**（`issue` 不够，见 `pr-gate.yml`）。不满足则评论并关闭 PR。

[E062](../_evidence/render.md#e062)

### approve-contributor.yml

在 `issue_comment: created` 触发。生效条件：评论以 `lgtmi`/`lgtm` 开头或结尾，**且**评论者具有 `admin`/`maintain`/`write` 权限。批准对象默认是 issue 作者；评论中 `@` 提及的用户优先。写入时 `lgtmi`→capability `issue`、`lgtm`→`pr`，已有 `pr` 不降级；随后以 `github-actions[bot]` 身份 commit 并 push 批准文件。普通用户评论 `lgtm` 不会改变任何资格。

[E063](../_evidence/render.md#e063)

## issue 模板的前置过滤

现行的 `.github/ISSUE_TEMPLATE/` 有四份文件，在 gate 之前就把不同类别的输入分流（**主仓要求**）：

- **bug.yml**：核心 bug 报告。模板要求先用 `pi -ne` 验证问题不是用户加载的扩展引起：

  > **Important:** before reporting an issue in core, please validate first with `pi -ne` that this is not caused by an extension you loaded.

  
  `pi -ne` 即 no-extensions 启动（**运行时事实**）：禁用扩展发现与内建扩展地启动 pi（显式 `-e` 路径仍可用），用于区分「核心 bug」与「用户扩展引发的问题」。复现步骤字段要求 "Minimal steps to trigger the bug."——最小复现是模板必填项，不是可选项。
- **contribution.yml**：变更/功能提案模板，自我定位为「新贡献者提交 PR 前的必经步骤」（"Propose a change or feature (required for new contributors before submitting a PR)"，见 `contribution.yml`）——提案在 issue 区发生、先于开 PR。
- **package-report.yml**：报告 pi.dev 上列出的有问题 package（"Report a problematic Pi package listed on pi.dev"，见 `package-report.yml`），打 `package-report` 标签并要求给出 npm 包名与版本——第三方 package 生态的问题走独立入口，不与核心 bug 混流。
- **config.yml**：禁用空白 issue，把使用问题引去 Discord。

[E064](../_evidence/render.md#e064)

模板层与 gate 的分工互补：gate 管「谁有资格发」，模板管「发的内容进入哪条通道」。

## 触发边界与反例

**gate 检查的是贡献资格，不是质量**。以下反例划清它能证明什么：

- gate 工作流自身不读取 issue 模板、不运行 `npm run check`、不做任何技术可行性或设计判断；issue 内容质量由维护者人工重开时把关。
- `lgtm` 只表示「允许你提 PR」，不是代码质量批准；`lgtmi` 连 PR 权限都不给。把 `lgtm` 理解为「维护者认可了这个方案」超出证据。
- pr-gate 触发器是 `opened`，所以它不是「每次 push 都重新检查批准状态」的门禁；仓库文件中也没有可见的 branch protection required-check 配置来补这个面。PR 打开后追加的提交不重新过 gate。
- gate 通过 ≠ CI 通过：CI 是另一个工作流、另一套触发器（[04 页](04-ci-matrix.md)）。
- `pull_request_target` 以默认分支的 workflow 定义运行并持有写权限 token，pi-mono 用它读取默认分支的批准文件；这也意味着 PR 分支上的改动不影响 gate 判定逻辑本身。

**扩展仓建议**：如果独立扩展仓也面临低质量 issue 泛滥，可参考「默认关闭 + 显式批准 + 批准状态有权威文件」这一组合，但门槛值、命令词、是否自动化都是**仓库自定**；小型扩展仓通常用模板前置过滤即可，不必复制三个工作流。

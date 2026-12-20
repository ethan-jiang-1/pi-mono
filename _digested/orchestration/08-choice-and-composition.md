# 08 · 选择决策、组合模式与诚实空白

pi 没有“什么时候用哪个原语”的中心路由文本——这句话本身是本页的第一个事实。本页做三件事：登记选择语义实际住在哪；给出跨原语的组合模式；诚实登记官方没说清的空白。

## 选择语义住在哪

| 通道 | 例子 | 与 DSH 的差别 |
|------|------|---------------|
| 工具 `description` | subagent 工具：“Delegate tasks to specialized subagents with isolated context. Modes: single… parallel… chain…”（`packages/coding-agent/examples/extensions/subagent/index.ts`） | DSH 每个原语还有独立 `tool:*` prompt 策略节；pi 的策略语义通常只有 `description` 一段 |
| 范本 README | subagent / plan-mode 的 README 用“什么时候装它”的段落回答选择问题 | pi 把使用哲学放进 `examples/`，不进模型上下文 |
| 系统提示内的工具契约 | 内置工具的 `promptSnippet` 聚合进 “Available tools”（[`harness/04-Self-Description/4.2`](../harness/04-Self-Description/4.2_tool_prompt_contract.md)）；codemode 的 `toCodemodeDeclaration` 将隐藏工具的 `promptGuidelines` 随声明一并透出 | 同 DSH “策略随工具走”的约定，但无强制门禁 |

**路由是单向且局部的**：`packages/codemode/README.md` 说自己适合 “remote APIs, MCP servers, application services”；subagent README 说自己适合隔离上下文的任务——但没有任何文本回答“subagent 还是 codemode 还是直接自己做”。pi 的立场是把这类判断留给模型与用户，把每级的合同写清楚。这是与 DSH 的真实哲学差异：DSH 用组合压力证明路由知识值得中心化整理；pi 用 core-minimal 证明它值得留在现场。

## 实操判据（本目录的推断，非官方文本）

| 任务形状 | 默认选择 | 理由 |
|----------|---------|------|
| 单步、上下文够用 | 直接做 | 无原语开销（[01](./01-loop.md)） |
| 多步计划，需要人批准 | plan-mode 扩展 | 计划→批准→执行闭环已是完整范本（[02](./02-extension-seam.md)） |
| 上下文内留痕、防遗忘 | todo 扩展 | 状态随 branch，分支安全（[02](./02-extension-seam.md)） |
| 聚合大量工具结果或批跑分类/生图模型，中间值不想进上下文 | codemode | 嵌套调用与 `models.*` 中间结果不进 LLM 上下文（[04](./04-codemode.md)） |
| 独立上下文的完整子任务（调研/审查/实现） | subagent 扩展 | 进程级隔离；一次性（[03](./03-subagent.md)） |
| 外部工具生态 | MCP 接入 | 适配为 `AgentTool`，经 exposure 与 `isMcpInputSchemaDeclarable` 分流（[05](./05-ecosystem-tools.md)） |
| 跨重启、需要 fan-out/fan-in、外部审批/webhook 挂起或崩溃恢复 | durable（experimental） | 唯一的持久任务层，支持 `sleeping` / Signals / Gates / `ToolPark` 与三种 join（[07](./07-durable-tasks.md)） |
| 长会话换方向 / 撤回决策 | 会话分支 | 指针移动，历史不改（[06](./06-session-plane.md)） |

## 组合模式（源码支撑）

**A · 计划 → 委派**：plan-mode 产出编号步骤 → 人工批准 → 执行阶段把适合的步骤交给 subagent（codemode / subagent 均可从扩展里以工具身份调用）。支撑事实：执行阶段恢复全量工具面后，subagent / codemode 均在活跃集合内（`packages/coding-agent/examples/extensions/plan-mode/index.ts`）。

**B · codemode × MCP**：把 MCP server 工具注入沙箱，脚本经 `api()` 按需发现并通过 `pendingNamespaces` 按需等待连接、批量调用聚合——`packages/codemode/README.md` 明说该包适合暴露 MCP servers 给模型脚本，同时这也是 `isMcpInputSchemaDeclarable` 不合规工具的唯一调用通道（[04](./04-codemode.md)、[05](./05-ecosystem-tools.md)）。

**C · todo × 分支重放**：委派/实验前让模型记录 todo；分支回滚后 todo 自动回到那个时点（`packages/coding-agent/examples/extensions/todo.ts`）。

**D · durable 的后台回传与无进程挂起等待**：后台 subagent 的答案由 reporter 任务以 follow-up input 投回父会话，`requestId` 防重启重复发送（`packages/durable/test/examples/22-subagent-background.ts`）；前台等待子代理则可提交带 `notify` 的请求并 `ToolPark` 挂起在内置 `SubmissionSettled` 信号上，释放进程直到子代理结算（`packages/durable/test/examples/43-subagent-waits.ts`）。

## 诚实空白（官方未说清，登记在案）

1. **无跨原语路由文本**：上述“subagent vs codemode vs 直接做”没有官方判据；选择语义散在各 `description` / README。
2. **无递归深度预算**：subagent 扩展无 depth 参数，子进程默认加载用户级扩展——递归委派的上限由用户安装范围决定，扩展不设防（[03](./03-subagent.md) 边界节）。
3. **无任务级回滚**：分支是会话级指针移动，不撤销工作区文件改动；文件防护是独立扩展（git-checkpoint 等）的事。
4. **coding-agent 侧无自动推进器**：没有 idle 续轮（goal 式）、没有 wall-clock 触发（schedule 式）；“接下来做什么”要么模型自己续，要么用户说话；跨重启定时/信号驱动只存在于 durable 层（[07](./07-durable-tasks.md)）。
5. **coding-agent 侧无后台作业平面**：subagent 是一次性前台等待；`background: true`、Signals 挂起与 `afterRun` 持久子任务只存在于 durable 侧；普通会话内没有后台作业平面。

## 收尾纪律

pi 没有 harness 级收尾规则（DSH 的“最终答案前收 job”式条文在 coding-agent 不存在）；现场能找到的收尾约定都在范本里：subagent 的 50 KB 输出封顶（`PER_TASK_OUTPUT_CAP`）与失败诊断回传、chain 首败即停、plan-mode 完成后清除执行状态防 resume 复活旧计划（`packages/coding-agent/examples/extensions/plan-mode/index.ts`）。在 durable 侧，`onYield` / `afterTools` / `afterRun` 的 `hookTask()` 与 `completing` 状态提供了持久层的机械收尾点，但是否安装仍由宿主决定。**缺省立场是：收尾判断归模型与扩展/宿主作者。**

## 与 DSH 的阶梯对照（一段话）

DSH 的阶梯是“原语包的清单”（todo / plan / subagent / workflow / ralph / goal / jobs / schedule / teams，各有独立合同与挂载状态）；pi 的阶梯是“一个强单级 + 构造面”：内核把所有同上下文编排压成双队列与钩子，把异上下文编排留给扩展、沙箱与独立 durable 内核。两边的共同点在纪律层：完成证据分层、失败不炸环、状态从持久事实重建。系统性对照见 [`_faq_on_digested/06_pi_vs_dsh/`](../../_faq_on_digested/06_pi_vs_dsh/answer.md)，本目录不重复其论证。

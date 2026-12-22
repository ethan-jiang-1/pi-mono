# 投资重心的迁移

## 问题

传统 SDLC 的成本结构是：写代码贵，所以流程围绕「别浪费编码时间」设计（先充分评审需求、尽量复用、保兼容以免重写）。当 agent 能在几分钟内写出几百行，这个假设反了。哪些环节变贵，哪些变便宜，决定投资该放在哪里。

## 判断（本语料综合）

![SDLC 各环节的投入重心迁移](./figures/cost-shift.svg)

| 环节 | 变化 | pi-mono 里的投资表现 |
|---|---|---|
| 写实现 | 变便宜 | 交给 agent，人不逐行写 |
| 设计 | 变贵（错了就大规模返工、或被 agent 高速做错） | 设计写进它改动的文档，与代码同一提交 |
| 评审 | 变成瓶颈，且须换形态 | 双模型、新开 agent；先落地、跑起来，再评审 |
| 验收 | 人的时间最贵，用在最关键处 | 部署到测试 Pi，由提出者上手（桌面与手机） |
| 准入 | 变成保护稀缺资源的闸 | 默认关闭，批准放行 |
| 文档 | 从「事后补」变成「执行输入」 | 按角色给的 reading path 通读，再动手 |
| 决策记录 | 从可选变必须 | 数百条编号决策，一物一名 |

下面逐项给证据。

## 1. 设计写进文档，与代码同一提交

本基线的 `apps/roam/docs/process.md`（How we work）不再要求动工前把计划写成 issue 评论。它写的是：Linear 持有主题与 backlog，「never a change's design」；一笔改动决定了什么，就写进它改动的文档，在同一提交里。文档要引用文件与名字（函数、类型、测试标题），不引用行号，因为行号每次提交都会移动（[E132](../_evidence/render.md#e132)）。

agent 的速度仍然让「开工后再想」的代价被放大，所以设计的位置从「动工前的计划文档」搬到了「与代码同提交改的文档」。`packages/chord/docs/slices.md` 的要求没有变：每个 slice 先有一页规格并经 owner 批准，才派 builder 去做。

## 2. 文档是执行输入，所以文档的准确性变成工程指标

Builder 与 reviewer 都必须按 `apps/roam/docs/README.md` 给出的 reading path 通读，再读代码；`slices.md` 补充：

> Implementers and reviewers read the slice spec, the feature map below and the whole of `design.md` in full, and check the work against all three; a slice spec's section citations are for orientation, not a reading limit

文档因此不是「给人参考」，而是 agent 的上下文。所以流程要求：指南错了或沉默了，**同一次提交修复**。每个 slice 还要新增一个可运行示例 `test/examples/NN-topic.ts`，既给 owner 跑着看，也给用户作参考；示例是会被执行的文档，不会无声腐烂（[E132](../_evidence/render.md#e132)）。

## 3. 人的时间集中在三个控制点

![人、agent、评审者、机器在一次改动里的出场](./figures/human-agent-swimlane.svg)

`process.md` 的 Who decides 与 Review 把人放在：

1. **决定**：你的插件归你；别人的插件要商量；base、things layer 与 harness 谁都能改，但要先 ping Mario 并接受评审；API 与命名归 Mario；Chord 与 Durable 任何改动（连 bug fix）都要 Mario 先同意。
2. **先跑起来**：改动落地后立刻部署到团队的测试 Pi，由提出的人上手试（桌面与手机），不对就现场迭代。
3. **评审回合**：只对 base、`/v1*`、things layer、harness、Chord 与 Durable，两个新开的 agent 读整笔改动。

向 Mario 提问有固定格式（问题、代码、改动、影响与代价、推荐），依赖答案的工作等待（[E133](../_evidence/render.md#e133)、[E140](../_evidence/render.md#e140)）。

## 4. 准入成为一等工序

`CONTRIBUTING.md` 的 Contribution Gate、`pr-gate.yml`、`issue-gate.yml`、`APPROVED_CONTRIBUTORS` 把「谁的输入值得花维护者时间」变成自动化流程。传统开源项目欢迎一切 PR；这里把维护者注意力当稀缺资源收费。这不是对 AI 的敌意，而是对**量**的防御：

> A reply is maintenance work too.

（[E134](../_evidence/render.md#e134)）

## 5. 跟踪粒度：Linear 只持有主题，决定写进文档

本基线的 Pi Roam 不再用阶段标签跟踪进度：Linear 持有主题与 backlog，一个 issue 说清问题并链接已有的东西；一笔改动的设计写进它改动的文档。状态不再靠站会或标签同步，因为推进者是 agent，能被读到的地方只有仓库与 issue（[E132](../_evidence/render.md#e132)）。

## 6. 决策被编号和代谢

`apps/roam/docs/things-decisions.md` 实际编号决策已记至第 **273** 条（文件头注仍写 `items 1 to 247`），`names.md` 规定「一物一名」，用词要在插件、契约、代码与文档里一致，新词由 Mario 决定。`apps/roam` 已扩展至 44 个插件、30 份 docs Markdown 与 27 份 `mutations.ts`。对 agent 来说，同物异名意味着检索失败和误解；决策编号让「为什么这样」可以被找到，而不是靠记忆（[E135](../_evidence/render.md#e135)）。

## 对扩展仓作者

- 把设计写进会被读到的文档，并与代码同一提交；跨基础代码或跨包的改动先问人。
- 把指南当代码维护：指南与实现不一致，视同缺陷，同一次提交修。
- 明确你自己的「人必须在场」的三个点；其它都可以放手。
- 小团队不需要照搬 Pi Roam 的 Linear 流程；保留的是「决定有记录、文档与代码同提交」。

## 限度

- Pi Roam 流程针对一个多人、多包、有明确 owner 的团队，规模裁剪后才适合独立扩展仓。
- 「实现变便宜」是对流程重心的解读。仓库没有量化各环节占用的时间，不能据此断言比例。
- 本页描述的是本基线的 Pi Roam 流程。较早基线（`v1.8.0`）的流程是「计划先行 + 阶段标签 + Sign-off」，两者不是同一套制度；不要把旧流程的结论套到本基线上。

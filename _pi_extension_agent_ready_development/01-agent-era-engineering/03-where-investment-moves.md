# 投资重心的迁移

## 问题

传统 SDLC 的成本结构是：写代码贵，所以流程围绕「别浪费编码时间」设计（先充分评审需求、尽量复用、保兼容以免重写）。当 agent 能在几分钟内写出几百行，这个假设反了。哪些环节变贵，哪些变便宜，决定投资该放在哪里。

## 判断（本语料综合）

![SDLC 各环节的投入重心迁移](./figures/cost-shift.svg)

| 环节 | 变化 | pi-mono 里的投资表现 |
|---|---|---|
| 写实现 | 变便宜 | 交给 agent，人不逐行写 |
| 设计与计划 | 变贵（错了就大规模返工、或被 agent 高速做错） | 计划先行，写成可评审文本 |
| 评审 | 变成瓶颈，且须换形态 | 双模型、新开 agent、轮转到清零 |
| 验收 | 人的时间最贵，用在最关键处 | 讲解、真机测试、签字 |
| 准入 | 变成保护稀缺资源的闸 | 默认关闭，批准放行 |
| 文档 | 从「事后补」变成「执行输入」 | builder 必须通读指南再动手 |
| 决策记录 | 从可选变必须 | 数百条编号决策，一物一名 |

下面逐项给证据。

## 1. 计划先行，且计划本身要可评审

`apps/p4/docs/process.md` 的 Design 阶段要求在动工前把计划写成 issue 评论（或描述），内容包括：旧功能哪些保留、哪些迁移、哪些提议丢弃；扩展点；运行路径（服务端、会话 worker、页面各跑什么，并追踪一次请求）；要创建或修改的文件；契约；**逐条测试用例**和性能目标；开放决策，每个写成「问题、例子、选项、推荐」。

只有计划完整、开放决策已定，才进入 Implementation。agent 的速度意味着「开工后再想」的代价被放大：错误的方向会被快速、大量地实现出来（[E132](../_evidence/render.md#e132)）。

`packages/chord/docs/slices.md` 同样要求每个 slice 先有一页规格并经 owner 批准，才派 builder 去做。

## 2. 文档是执行输入，所以文档的准确性变成工程指标

Builder 与 reviewer 都必须「in full」通读 README 列出的指南、目标 API、决策表，再读 issue，再读代码。`slices.md` 补充：

> Implementers and reviewers read the slice spec, the feature map below and the whole of `design.md` in full, and check the work against all three; a slice spec's section citations are for orientation, not a reading limit

文档因此不是「给人参考」，而是 agent 的上下文。所以流程要求：指南错了或沉默了，**同一次提交修复**。每个 slice 还要新增一个可运行示例 `test/examples/NN-topic.ts`，既给 owner 跑着看，也给用户作参考；示例是会被执行的文档，不会无声腐烂（[E132](../_evidence/render.md#e132)）。

## 3. 人的时间集中在三个控制点

![人、agent、评审者、机器在一个包的各阶段的出场](./figures/human-agent-swimlane.svg)

`process.md` 的 Who decides 和 Sign-off 把人放在：

1. **动工前**：包的拥有者决定包内取舍；跨包由双方拥有者决定；基础代码、API、命名、Chord、Durable 归 Mario；agent 不决定。
2. **评审后**：看讲解视频或 5 分钟说明，向实现者提问，确认其理解代码。
3. **真实世界**：在真机、真浏览器上验。agent 的测试再多，也不替代设备上的人手测试。

这三个控制点与「agent 不做决定」的提问协议见 `process.md` 的 Who decides 与 Sign-off（[E133](../_evidence/render.md#e133)）。

## 4. 准入成为一等工序

`CONTRIBUTING.md` 的 Contribution Gate、`pr-gate.yml`、`issue-gate.yml`、`APPROVED_CONTRIBUTORS` 把「谁的输入值得花维护者时间」变成自动化流程。传统开源项目欢迎一切 PR；这里把维护者注意力当稀缺资源收费。这不是对 AI 的敌意，而是对**量**的防御：

> A reply is maintenance work too.

（[E134](../_evidence/render.md#e134)）

## 5. 跟踪粒度：用 issue 阶段标签代替会议

p4 在 Linear 里给每个包一个阶段标签：`Design → Implementation → Review ↔ Polish`，谁推动阶段，谁同一刻改标签并在 issue 评论里写原因。仓库不靠站会同步状态，因为推进者是 agent，状态必须在机器可读的地方（[E133](../_evidence/render.md#e133)）。

## 6. 决策被编号和代谢

`apps/p4/docs/things-decisions.md` 记录了 208 条决策，`names.md` 规定「一物一名」，用词要在代码、契约、文本中保持一致。对 agent 来说，同物异名意味着检索失败和误解；决策编号让「为什么这样」可以被找到，而不是靠记忆（[E135](../_evidence/render.md#e135)）。

## 对扩展仓作者

- 把一次非平凡改动的**计划**写成文本再动手：影响的文件、契约、测试用例、开放决策。
- 把指南当代码维护：指南与实现不一致，视同缺陷，同一次提交修。
- 明确你自己的「人必须在场」的三个点；其它都可以放手。
- 小团队不需要照搬 p4 的 Linear 流程；保留的是「阶段显式、推进者记录原因」。

## 限度

- p4 流程针对一个多人、多包、有明确 owner 的团队，规模裁剪后才适合独立扩展仓。
- 「实现变便宜」是对流程重心的解读。仓库没有量化各环节占用的时间，不能据此断言比例。

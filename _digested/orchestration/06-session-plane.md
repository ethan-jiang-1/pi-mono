# 06 · 会话平面：append-only 树、分支与恢复

编排会话一旦要支持重试、改道、回滚到某一步，如果底层是可变线性数组，改写历史就会破坏审计与派生状态；反过来，如果把 todo、plan 进度等状态另存一份外部文件，分支一分叉两边立刻失同步。

Pi 的会话平面是 `SessionManager` 管理的 **append-only JSONL 树**：历史不可变，“当前进度”只是可移动的 `leaf` 指针。所有派生状态都从当前分支重新折叠，但内存队列、工作区文件改动与并发进程写入必须划清边界。

![会话平面边界与状态隔离](figures/session-plane-isolation.svg)

**核心判断与边界**：
- **改道与回滚只是移动 `leaf` 指针**：每个条目带 `id` / `parentId`，分支不修改历史；`todo` 存 `toolResult.details`、`plan-mode` 重扫 `[DONE:n]`，因此分支后编排状态自动正确。
- **恢复重建事实层，不复活运行态**：`open()` / `continueRecent` / 终端 OSC 7577 续跑重放树和扩展条目，但未投递的 `steer` / `followUp` 内存队列与进行中的 run 不会复活。
- **树是指针级回滚，不是文件回滚**：分支不会撤销 cwd 工作区里的文件修改（需 `git-checkpoint` 等扩展）；且时间平面由人驱动，没有 wall-clock 触发器或 idle 续轮器。
- **单进程单例与隔离演进**：同一会话文件不支持双进程同写；子代理默认 `--no-session` 不写父树（只回流工具结果），多会话并行与崩溃恢复需走 SDK 多实例或 durable session。

---

## 深水区：树结构语义、恢复机制与输入队列入口

pi 的编排时间平面是**会话文件**：`SessionManager` 把会话存成 append-only 的 JSONL 树。这一页只讲它作为编排原语的四个事实：树结构、分支语义、状态重建惯例，以及 steer / followUp 的用户入口。压缩与 memory 的机制细节归 [`agent/03-Memory/`](../agent/03-Memory/)，轨迹不变量与 JSONL 条目解剖归 [`trajectory/`](../trajectory/)。

## 为什么是这个形状：设计考量

`SessionManager`（`packages/coding-agent/src/core/session-manager.ts`）的类 docstring 一句话定位：“Manages conversation sessions as append-only trees stored in JSONL files. Each session entry has an id and parentId forming a tree structure. The 'leaf' pointer tracks the current position. Appending creates a child of the current leaf. **Branching moves the leaf to an earlier entry, allowing new branches without modifying history.**”

**树而不是线性日志**，换来的是：历史不可变（append-only），而“当前进度”只是一个指针。对编排的含义是——**重试、改道、回滚到某个决策点，都是移动指针，不是改写历史**；配合 todo 的“状态存 `toolResult` details 随 branch 重建”（[02](./02-extension-seam.md) 样本一），分支后的编排状态自动正确。pi 没有任务级 rollback 命令（DSH 也没有，见其 orchestration-ladder 09 页的核对），它有的是**会话级的时间指针**。

## 机制

### 树与分支

- 条目带 `id` / `parentId`，当前路径 = root 到 leaf；
- `SessionManager.getBranch(fromId?)` 返回活动分支；扩展的 `ctx.sessionManager.getBranch()` 即由此而来（todo 的 `reconstructState` 直接消费它）；
- 分支摘要（`branch_summary` 条目）与 compaction 摘要共同构成长会话的路径解析（`buildSessionProjection()` / `buildSessionContext()` 沿叶路径折叠 compaction 检查点、分支摘要与 `context_edit` 改写）。

### 恢复

恢复 = 打开会话文件（`SessionManager.open(path)` / `continueRecent`）并重放树（或经终端 OSC 7577 续跑协议恢复同一会话与 CLI 限制参数，详见 [`trajectory/02`](../trajectory/02-session-jsonl-anatomy.md)）。恢复重建的是**事实层**（条目、扩展 custom entry、todo / plan 状态），不重建运行态：双队列里的未投递消息、进行中的 run 都不复活（[01](./01-loop.md) 边界节、[02](./02-extension-seam.md) 边界节）。plan-mode 的 resume 重扫最后一个执行标记之后的消息重建 `[DONE:n]` 进度，是这套惯例的完整示范：**派生状态永远从持久事实重新折叠，而不是单独持久化一份会漂移的副本**。

### steer / followUp 的用户入口

`AgentSession`（`packages/coding-agent/src/core/agent-session.ts`）把内核双队列包成带输入处理的入口：

- `steer()` / `followUp()` 方法，含技能命令与 prompt 模板展开，扩展命令报错；
- 流式期间的 `sendUserMessage` 必须显式声明 `streamingBehavior: "steer" | "followUp"`，否则排队失败——**语义选择强制显式**；
- 待投递消息进入 UI 队列显示，投递后移除。

## 边界与上限

- **时间平面是人驱动的**：分支、恢复、`--resume` 都由用户发起；pi 没有 DSH schedule 那样的 wall-clock 触发器，也没有 goal driver 那样的 idle 续轮器——“接下来该做什么”的自动推进不在这一层。
- 会话是**进程内单例**（`SessionManager` 打开一个文件）：同一会话文件被两个进程同时写不是受支持场景；多会话并行编排要走 SDK 多实例或 durable（experimental）。
- 树给的是**指针级回滚**，不是内容级回滚：分支后，工作区里的文件改动不会被撤销（文件系统不在会话树里；git-checkpoint 等防护是另一个扩展的事）。

## 与相邻原语的关系

- todo / plan-mode 的状态重建消费 `getBranch()`（[02](./02-extension-seam.md)）；
- durable 把同样的“事实先行”纪律做成存储合同：先 commit 再展示（[07](./07-durable-tasks.md)）；
- subagent 默认 `--no-session` 不消费这层（[03](./03-subagent.md)）——委派结果不进父会话树，只有工具结果进。

## 源码入口

| 路径 | 符号 / 一句话 |
|------|--------------|
| `packages/coding-agent/src/core/session-manager.ts` | `SessionManager`（append-only 树、leaf 指针、`open()`、`getBranch()`、`buildSessionProjection()`、`buildSessionContext()`） |
| `packages/coding-agent/src/core/agent-session.ts` | `AgentSession.steer()` / `followUp()` / `sendUserMessage()`（强制 `streamingBehavior`） |
| `packages/coding-agent/examples/extensions/plan-mode/index.ts` | `session_start` 重扫执行标记重建派生状态 |

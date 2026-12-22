# 07 · durable tasks：持久编排层与工具执行内核

`packages/durable`（`@earendil-works/pi-durable`）是 pi 阶梯上唯一把**编排运行态本身变成持久事实**的一级：对话、条目、任务、提交、文档与工具调用全部经事务落盘后再展示，“If the process dies mid-turn, reopening the storage picks the work up where it stopped”（`packages/durable/README.md`）。它既是持久任务编排器（child tasks、三种 join policy、owned conversations、自底向上 abort），也是**可挂起的工具执行内核**（内建 Code Mode 与 parking、Signals & Gates、`ToolPark` 可挂起工具、嵌套工具调用、hooks 生成子任务、`tool-search` 与 `pi-images` 适配）。它已在 `apps/p2` 与 `apps/roam` 中作为底层运行时使用，但包本身仍标为 experimental，API 随版本演进。

## 为什么是这个形状：设计考量

普通 pi 会话（[06](./06-session-plane.md)）的事实层是会话树，但**编排运行态**（哪个任务在等谁、谁拥有哪个子代理、等外部审批或 webhook、重启后从哪继续）不在事实层里——双队列是内存的，subagent 是一次性的。durable 的答案是把运行态压进同一条事务提交线：任务状态只能经事务提交改变，Scheduler 从已提交状态推进工作，崩溃后从 checkpoint 恢复，等待外部世界时直接释放进程与 invocation。**持久事实、派生投影、内存权限的边界被明确画出来**：`TaskGraphView` 的注释直说 “built on the Session line by its first observer… advances from the Session's commit publications, **which are durable**”（`packages/durable/src/harness/task-graph.ts`）。

## 机制

### 任务状态机与三种 JoinPolicy

![durable 任务状态机、Signals/Gates 与 ToolPark](./figures/task-states.svg)

- **五个活跃状态 + 终态**：活跃状态集为 `pending | running | waiting | sleeping | completing`（`TaskGraphState` 定义于 `packages/durable/src/harness/task-graph.ts`，完整 `TaskState` 定义于 `packages/durable/src/types.ts`）；进入 `terminal` 后立即离开 TaskGraph。
- **重启后的诚实投影**：重启后原先处于 `running` 的任务在被重新调度前显示为 `pending`——图上反映的是已提交状态，而不是推测的运行态。
- **`waiting` 与三种 `JoinPolicy`**（`packages/durable/src/types.ts`）：任务提交 `{ status: "waiting", checkpoint, on: [taskId...], policy }` 后不再持有 invocation，就绪后由 Scheduler 恢复：
  - **`allSettled`**：`on` 中全部任务进入终态才恢复（`on` 可包含非己拥有的任务）；
  - **`failFast`**：首个子任务失败时立即 abort 其余子任务，全部结清后恢复；
  - **`any`**：`on` 中任意至少一个任务进入终态即恢复，唤醒原因记录于 `task.state.wake`（`{ reason: "tasks", ended }`）。
- **扇出/扇入即顺序代码**：fan-out 由 `tx.createTask` 循环产生，fan-in 是一次 `waiting` 提交（官方 checkout/payments 示例 `packages/durable/test/examples/23-child-tasks.ts`）——**DAG 不是独立数据结构，而是可跨重启的状态提交**。

### `sleeping`、Signals 与 `WakeReason`

任务等待时间或外部世界时，不占 invocation、不阻塞进程退出，也不会让 `harness.wake()` 报 `active`（仅向宿主报告最早的到期时刻 `at`）：

- **定时与宿主时钟**：`runtime.sleepUntil(until, checkpoint, context)` 或在 `runtime.commit()` 中返回 `{ status: "sleeping", until?, signals?, checkpoint }`（至少给出 `until` 或非空 `signals`；两者都有时先到者唤醒）。默认使用宿主计时器（长 sleep 由 `packages/durable/src/timers.ts` 按 `MAX_TIMER_DELAY = 2_147_483_647` 分片防 32 位 `setTimeout` 溢出）；Cloudflare Durable Objects 等可驱逐宿主可传入 `HarnessOptions.onWake` 与 `setTimer`/`now`，由 DO `alarm()` 调 `harness.resume()` 唤醒而零常驻计时器。相位内临时节拍改用非持久的 `runtime.setTimer(cb, delayMs)`。
- **强类型 Signals**（`packages/durable/src/signals.ts`）：
  - **定义**：`defineSignal({ name, version, schema, migrate? })` 用 `@earendil-works/pi-schema` 定义 JSON 信号（校验拒绝 `bytes`/`bigint`/`undefined` 等非 JSON schema，支持跨版本迁移），通过 `token.key(key)` 构造 `SignalKey<T>`。
  - **投递与状态**：外部宿主调用 `harness.signal(taskId, token, key, value, context)` 或事务内调用 `tx.signal(...)`，值存入任务 memo `pi.signal.<name>/<key>`，返回 `SignalResult`（`"delivered" | "duplicate" | "invalid" | "closed" | "not_found"`）。支持**早到信号**（任务尚未 sleep 时先到的值会保留，一旦 sleep 立即唤醒）；每个 key 仅消费一次（唤醒时标记 `consumed: true`，二次 sleep 同 key 被拒）；截止先到则标记 `{ expired: true }`。
  - **读取与唤醒原因**：任务/工具通过 `runtime.readSignal(token, key, context)` 或 `api.readSignal(...)` 读取 `SignalState<T> | undefined`（`{ kind: "value", value }` 或 `{ kind: "expired" }`）。`WakeReason`（写入 `task.state.wake` / `api.wake`，持续到下次提交）区分四种原因：`{ reason: "time" }`、`{ reason: "expired" }`、`{ reason: "signal", signal, key }`、`{ reason: "tasks", ended }`。
  - **内置 `SubmissionSettled`**：`"pi.submission-settled"` 信号配合 `SubmissionDraft.notify: { taskId, key }`，在提交结算的同一事务内把结算记录投递给等待任务，使工具无需占用进程即可等待子代理完成。

### 可挂起工具（`ToolPark`）与 `beforeTool` 审批门

设计规格见 `packages/durable/docs/suspendable/spec.md` 与 `book.md`，核心机制落在 `packages/durable/src/harness/parks.ts` 与 `packages/durable/src/harness/tool.ts`：

- **`ToolPark`**（工具执行挂起）：工具的 `execute()` 除了返回 `ToolExecutionResult`，还可返回两种 park：
  - `{ kind: "sleep", signals?, until?, checkpoint? }`（等 webhook、人工回复或轮询退避，示例 `40-tool-waits-for-webhook.ts`、`41-tool-polls.ts`）；
  - `{ kind: "wait", on, policy, checkpoint? }`（等并行子任务或嵌套调用，配合 `api.executeTool(..., { key, wait: false })` 与 `policy: "any"`，示例 `42-parallel-children.ts`；或配合 `SubmissionSettled` 等子代理，示例 `43-subagent-waits.ts`）。
  - 挂起期间工具不持有进程，重启时处于 parked 的工具不重跑任何代码（即使非 `replay: "safe"`）并保留其嵌套调用与子任务；唤醒后以原参数重入 `execute()`，通过 `api.wake` 与 `api.checkpoint` 续接。
  - **边界校验与包装器纪律**（`packages/durable/src/harness/parks.ts`）：`isPark()` 与 `parkError()` 拒绝混入结果字段（`output`/`structuredOutput`/`isError` 等）或非法 kind 的 park（违规以 `invalid_park` 错误结果收口）；`wrapComposite()` 通过 `BASE_PARKS` 符号追踪原始工具返回的 park，禁止 `wrapTool()` 装饰器擅自发明 park（wrapper 只能原样透传 base 的 park）。
  - **`cancel` 补偿钩子**：工具可提供可选 `cancel(args, api, context)`，在挂起期间被 abort、唤醒后未再次 park 即被 abort、或非 replay-safe 唤醒后被中断时执行外部清理（带上次 park 的 `api.checkpoint`，但不能再创建子任务或嵌套调用）。
- **`beforeTool` Gates**（执行前审批门，示例 `44-approval-gate.ts`）：
  - `ToolTask` 的 `beforeTool` hook 可返回 `{ sleep: { signals?, until? } }`（`GateSleep`）在工具真正执行前将其挂起，槽位在 `pi.live` 显示为 `sleeping`。
  - 唤醒后 `pi.tool` 从 `call` 阶段顶部重跑全部 `beforeTool` hook，gate 通过 `api.readSignal()` 读取审批信号决定放行、`{ block }` 拒绝或以新 key 再次挂起；安装/移除扩展或 reopen Harness 会自动唤醒挂起中的 gate，按当前注册表重新裁决（deadline 须经 `api.memo()` 固定以保证幂等）。

### Hooks 生成持久子任务（`hookTask()`）

`GenerationTask` 的三个扩展钩子可通过 `hookTask(Task, input)` 返回持久子任务，由当前 generation 拥有并在指定边界等待完成（`packages/durable/src/harness/types.ts`、`packages/durable/README.md`）：

| 钩子 | 时机 | 子任务能做什么 | 示例 |
|------|------|---------------|------|
| `onYield` | 模型给出最终回答但本轮输入尚未结算 | 子任务审核回答并返回 `YieldDecision`（首个返回 `{ continue }` 的任务将 agent 打回同一 run 续跑，否则回答生效、`Submission.wait()` 才 resolve） | `45-review-on-yield.ts` |
| `afterTools` | 单轮全部工具结算完成后 | 子任务可返回 `AfterToolsDecision`（`{ terminate: true }` 立即结束 run），或在终态提交里向对话注入 steer 改道 | `46-after-tools-terminate.ts` |
| `afterRun` | 最终回答已提交且输入已结算 `done` 后 | 执行持久收尾工作（如编辑后自动跑测试），期间对话保持 busy、支持 Stop/abort 与崩溃恢复；子任务可在终态提交里通过 `handle.admit(tx, draft)` 写入记录或追加 follow-up | `32-tests-after-edits.ts` |

- **`onRunEnd()`、`abort()`、`subject()` 与 `recordUsage()`**：`Conversation.abort()` / `ConversationHandle.abort()` 改为返回 `ConversationAbortResult`（`{ withdrawn }`，Breaking）；新增只读钩子 `onRunEnd(end, api, context)`（run 结束提交发布后一个 microtask 触发，不持久化、不 await）、`HookApi.agent(context)`、`ToolRegistration.subject(args, outcome?)`（为嵌套调用保存作用对象摘要，上限 1,024 字符）与 `recordUsage()`；codemode 仅等待 parked 嵌套调用时自动停机释放 VM（`#12026`，配合 `pi.codemode.deadline`）。
- **所有这些 hook 子任务自身同样可以 `sleeping` 等待外部信号而不占进程。**

### `pi.tool` v5、嵌套工具调用与 `pendingNamespaces`

内置工具任务 `ToolTask`（`name: "pi.tool"`，`packages/durable/src/harness/tool.ts`）已演进至 **version 5**：

- **版本演进**：v1 仅含模型直接调用 → v2 引入嵌套调用 `kind` → v3 加入 `unoffered`（即使模型调用未提供的工具也落为 `pi.tool` 任务并经 `afterTool` 统一结算）→ v4 引入 `parked` 阶段与 `ToolPark` checkpoint → **v5** 引入嵌套输入的 `namespace` 与 checkpoint 的 `tool` 字段。
- **pending namespaces**（`packages/durable/src/harness/namespaces.ts`）：扩展可声明带 `pending: true` 的 `ToolNamespace`（`declaredNamespaces()` / `pendingNamespaces()`），例如仍在后台连接的 MCP server。当脚本或嵌套调用提前触及该命名空间下的工具时，`pi.tool` v5 的 `call` 阶段通过 `missingTool()` 识别其处于等待期，直接 `parkAtGate` 挂起等待（最多 1 分钟，每次注册表变化自动复查），工具就绪后按真实工具名验证并执行。
- **嵌套工具与结构化输出**：工具通过 `api.executeTool()` 发起嵌套调用，子调用是归调用者拥有的独立 `pi.tool` 任务，结果写入调用者作用域的 `NestedCallDoc`（`pi.tool.nested-call`）；`callers` 控制谁可调用（`model` / `tools`），`deferred: true` 配合 `@earendil-works/pi-durable/tool-search`（BM25）实现按需加载。

### owned conversations、自底向上 abort 与所有权索引

- **owned conversations（持久 subagent）**：subagent 工具在 `api.commit()` 中以 `ownership: { kind: "task", taskId: api.taskId }` 创建子 conversation，`replay: "safe"` 配合 `tx.scanConversations({ ownerTaskId })` 让崩溃重跑找到**同一个孩子**而非重复创建（示例 `21-subagent-foreground.ts`、`22-subagent-background.ts`、`43-subagent-waits.ts`）。父的 idle 以非 background 孩子 idle 为前提；`{ background: true }` 构成隔离边界，其拥有的工作在父 abort 后继续存活、也不让父保持 busy。
- **自底向上 abort**：abort 一个任务时，先 abort 它拥有的全部非 background 工作，待其全部结清后才启动它自己的 `abort` handler 执行补偿清理。
- **`abortOwned` / `ownedTasks`**（`TaskRuntime`）：提供直接所有权（不含子 conversation 内任务）的读写面。典型调用点在 `packages/durable/src/harness/tool.ts` 结算路径：调用者结算前先捞出所有 live 嵌套调用并并发打标取消，再提交自身结算。
- **所有权索引有界性与等待环具名拒绝**（`packages/durable/src/harness/scheduler.ts`）：
  - 调度器维护 `#below` / `#intent` / `#unloaded` / `#finalizeChecks` / `#runnable` / `#waiters` 六组索引，仅随当前 live work 增长；已结束任务的 owner 边在下方无 live 工作时自动收缩，无取消意图时零遍历；若旧 conversation 后续再生工作，则按需从存储重载链路。
  - wait-for 图（等待边 + ordinary owned work 边）维持严格无环不变式：`#validateWait` / `#waitCycle` 在提交 `waiting` 时即检测并抛错打印完整环路径（`Task <a> cannot wait on <b>: a -> b -> a is a wait cycle`）；`background` 任务不扣住 owner，因此允许等待其 conversation 的 owner。
- **`abandonOnRestart`**：仅被创建者在内存中 await、重启后不再恢复的任务（含非 replay-safe 嵌套调用）标为 `abandonOnRestart: true`，重开调度前即以 `abortReason: "restart"` 连同所拥有工作一并中止。

### Crash-loop guard（直接终态，无 parked 重试）

反复在“未提交新状态前”被崩溃或驱逐打断的任务会被自动截停：

- **计数规则**：`TaskRecord.restarts` 在 `open()` 时对崩溃/驱逐截断的 `running` 任务递增（正常 `close()` 不计数；任务提交任意新状态即清零）。模型请求中途崩溃按 `settings.retry` 退避重试，耗尽后 run 结为 `pi.live.runFailure`（reason `"interrupted"`）。
- **达到 `settings.restartLimit`（默认 5，`Infinity` 禁用）即直接终止**：
  - 工具调用以 `restart_limit` 错误结果结束（不再跑可能引发崩溃的 `afterTool`）；
  - compaction 失败并写入 `pi.live.compactionFailure`；
  - generation run 结为 `pi.live.runFailure`（reason `"restart_limit"`）；
  - 自定义扩展任务与屡次被截断的 abort handler 直接进入 `faulted`（`detail: { reason: "restart_limit" }`）；
  - 所有上述终止均经 `onReport` 上报 `task_interrupted` 或 `task_faulted`。
- **`BlockedReason` 边界**：TaskGraph 与 `harness.inspect()` 中的 `blocked` 仅代表注册表定义阻塞（`BlockedReason = "missing_task" | "task_too_old" | "migration_failed"`，见 `packages/durable/src/harness/scheduler.ts`），注册表变化解锁时自动通过 `onWake` 激活调度，不再用于 crash-loop 挂起。

### 存储提交模型、观察模型与 5 大存储后端

#### 批量提交合同（`CommitResult` tagged union）

`Storage.commit()`（`packages/durable/src/types.ts`）接受有序 batch 列表并返回 **tagged union `CommitResult`**：

```typescript
export type CommitResult =
	| { readonly kind: "stored"; readonly stored: number }
	| { readonly kind: "refused"; readonly stored: number; readonly refused: unknown };

// Storage.commit(batches, receive, context): Promise<CommitResult>
```

1. **逐 batch 原子提交**：每个 batch 获得独立单调 `seq`，后续 batch 的校验看得到前面 batch 的写入；
2. **首个拒绝即停**：遇首个被 Durable 自身不变式拒绝的 batch 时，它之前的 batch 全部持久，它与之后的都不落盘，返回 `{ kind: "refused", stored, refused }`；
3. **传输/存储错误整体 reject**：驱动、IO 或 `COMMIT` 异常直接 reject（视为未知结果，触发 Harness 失败关闭）；已收到的同步回执 `receive(index, seq)` 仍代表持久确认，实际发布由 Session 随后执行（可选 `Storage.publishing(publish, ctx)` 把发布包进存储作用域）。测试播种使用 `commitWrites()`。

#### 观察模型与延迟持久化

- **渲染状态优先**：通过 `Conversation.watch()`、`watchDoc()`、`watchTaskGraph()` 与 `observeCommits()` 观察提交后的状态（遵循 Chord tagged `WatchCall`，`retired` 为变更字段而非结束原因，同一地址重建文档可在同一 watch 上以整根替换继续送达）。`ConversationView.entries` 采用滑动窗口（初始最新 50 条，超 100 条裁回 50 条并以 `before` 标记截断点）；读取模型活跃上下文用 `Conversation.context()`，分页历史用 `Conversation.entries()`。
- **流式进度延迟落盘**：`CommitPersistence` 支持 `{ kind: "deferred", withinMs }`（默认 `settings.progress.persistWithinMs = 1000 ms`），对 partial answer 与运行中工具输出等仅改 `latest`/`initial` 文档的提交先即时推送到 watch/view，再合并到下一次读/写提交或最迟 `withinMs` 后落盘；代价是崩溃最多丢约 1 s 的流式进度（设为 `0` 恢复逐条立刻落盘）。

#### 5 个官方存储后端与 SQLite schema v3

| 后端 | 导入路径 | 特点与适用场景 |
|------|---------|---------------|
| **Memory** | 包根 / `@earendil-works/pi-durable/storage/memory` | `MemoryStorage`，纯内存，适合测试 |
| **IndexedDB** | `@earendil-works/pi-durable/storage/indexeddb` | `IndexedDbStorage.open(name)`，浏览器单写者（配合 Web Lock） |
| **JSONL** | `@earendil-works/pi-durable/storage/jsonl`（便携核） / `.../jsonl/node` | `openNodeJsonlStorage`，append-only 文件目录，支持 `{ fsync: true }` 与 `{ readOnly: true }`；全历史驻内存，长跑推荐 SQLite |
| **SQLite（schema v3）** | `@earendil-works/pi-durable/storage/sqlite` / `.../sqlite/node` / `.../sqlite/cloudflare` | 支持表前缀 `{ prefix }` 共享库；Node WAL 模式与 Cloudflare Durable Objects SQLite 适配器。**Schema 演进至 v3**（`packages/durable/src/storage/sqlite/migrations.ts`）：v1 建表 → v2 重建 `tasks` 表支持 `sleeping` → **v3 将索引字符串列（`tasks.kind`、`submissions.request_id`、`documents.kind`/`key_value`）从 JSON 字面量迁为纯文本**，并拒绝孤立代理项与 NUL |
| **StoreStorage** | `@earendil-works/pi-durable/storage/store` | `StoreStorage`（`packages/durable/src/storage/store/storage.ts`），构建在 **Chord v2 `Store`** 之上，经 `commitSeries`（返回值 `SeriesResult` 为 tagged union）与 guarded read 将 Durable 表与宿主应用表共享于同一 Chord store（示例 `35-durable-on-the-store.ts`） |

所有自定义后端可通过 `@earendil-works/pi-durable/testing` 的 `registerStorageConformance` 验证一致性。

### 能力面延伸：`pi-env` 远端执行与仓库内消费方

durable 的执行环境抽象 `ExecutionEnv`（`packages/durable/src/env/`）除本地 Node 实现外，由独立包 **`@earendil-works/pi-env`**（`packages/env/`）提供远端执行实现：“an agent's tools run on another machine, usually over SSH, while the Durable worker, its storage and credentials stay local”（`packages/env/README.md`）——工具的文件读写与命令执行跑在远端 daemon，而 Durable worker、存储与模型凭据留在本地。依赖方向为 `pi-env` → `pi-durable` + `chord`。

在 monorepo 内，`pi-env` 已不再是孤立包，而是被三个应用面直接消费或打包分发：

- **`apps/p2`**（`apps/p2/package.json`）：直接依赖 `@earendil-works/pi-env`；
- **`apps/roam`**（`apps/roam/package.json`）：直接依赖 `@earendil-works/pi-env`；
- **`apps/roam-mac`**（由 release workflow 从发布 commit 构建带 `stamp` 的 `pi-env` daemon，不再从 npm 搬运 pin）。

## 边界与上限

- **experimental**：包文档明确声明 API 仍会变动，无长期稳定承诺；当前 pi CLI（`packages/coding-agent`）默认会话不跑在 durable 上。
- **复杂度上限在包内**：没有 DSH goal 式的“人类可编辑长目标”，也没有跨 Session 的全局优先级调度器。
- **索引收缩的代价**：已结束链条被从内存索引丢弃后，若旧 conversation 再产生新工作，调度器需从存储重新加载其所有权链。
- **等待 != 业务正确**：`waiting` / `sleeping` / Signal 交付只保证状态机按契约推进，业务正确性仍须任务逻辑或 `onYield` / `afterRun` 验证。

## 与相邻原语的关系

- 它是 [03](./03-subagent.md) 委派模式的产品化终点（replay-safe 子代理、后台 reporter、无进程挂起等待 `SubmissionSettled`）；
- 它把 [06](./06-session-plane.md) 的“事实先行”升级为带事务提交、滑动视图与多存储后端的持久引擎；
- 与 [04](./04-codemode.md) 的关系：内建 `packages/durable/src/codemode/` 以 `pi.codemode.journal` 实现可崩溃重放的脚本编排；
- 与 [01](./01-loop.md) 的关系：`TaskScheduler` 在持久层重写了循环节拍——“何时跑下一步”由已提交状态、Timer/Alarm 与 Signal 决定，而不再依赖易失内存队列。

## 源码入口

| 路径 | 符号 / 一句话 |
|------|--------------|
| `packages/durable/README.md` | 官方全貌：Sleeping、Signals、Tools that park、Code Mode、Hooks、Child Tasks、Task Graph、Storage |
| `packages/durable/src/types.ts` | `TaskState`、`JoinPolicy`（`allSettled`/`failFast`/`any`）、`WakeReason`、`TaskRuntime`、`CommitResult`（tagged union）、`Storage` |
| `packages/durable/src/signals.ts` | `defineSignal()`、`SubmissionSettled`、`deliverSignal()`、`readSignal()`、`checkSleep()`、`sleepWake()` |
| `packages/durable/src/harness/parks.ts` | `isPark()`、`parkError()`、`BASE_PARKS`、`wrapComposite()` |
| `packages/durable/src/harness/tool.ts` | `ToolTask`（`pi.tool` v5）、`NestedCallDoc`、`beforeTool` gate sleep、pending namespace 等待、`restart_limit` 终结 |
| `packages/durable/src/harness/namespaces.ts` | `declaredNamespaces()`、`pendingNamespaces()` |
| `packages/durable/src/harness/scheduler.ts` | 调度器六组有界索引、`BlockedReason`、wait-for 环检测（`#validateWait`/`#waitCycle`）、`restartLimit` 终止与 `task_interrupted` |
| `packages/durable/src/harness/task-graph.ts` | `TaskGraphState`（5 活跃状态）、`TaskGraphView`（由 durable commit publications 增量推进） |
| `packages/durable/src/timers.ts` | `MAX_TIMER_DELAY` 长 sleep 分片 |
| `packages/durable/src/storage/sqlite/migrations.ts` | `SQLITE_MIGRATIONS`（schema v1 → v2 `sleeping` → v3 纯文本索引字符串） |
| `packages/durable/src/storage/store/storage.ts` | `StoreStorage`（基于 Chord v2 `Store` 的第 5 个存储后端） |
| `packages/durable/docs/suspendable/spec.md` | 可挂起工作（Signals、`ToolPark`、`beforeTool` Gates、`policy: "any"`）完整设计规格 |
| `packages/durable/test/examples/` | `21/22-subagent-*.ts`、`23-child-tasks.ts`、`32-tests-after-edits.ts`、`35-durable-on-the-store.ts`、`38-signals.ts`、`40-46-*.ts` |
| `packages/env/README.md` | `@earendil-works/pi-env` 远端工具执行（`apps/p2`、`apps/roam`、`apps/roam-mac` 消费） |

---

<!-- archive -->
## 版本史

- **v1.0.0–v1.0.3**：引入实验性 `packages/durable`，建立 4 活跃状态（`pending` / `running` / `waiting` / `completing`）、`allSettled` / `failFast` join、owned conversations 与自底向上 abort；`packages/env` 起步。
- **v1.2.0**：durable 扩为工具执行内核——独立新增 `packages/durable/src/codemode/`（与 coding-agent 平行）、`abandonOnRestart`、`abortOwned`/`ownedTasks`、嵌套工具调用与 `structuredOutput`、`tool-search`（BM25）、`images`、调度器 6 组有界索引（500 held tasks 从 12.3 s 降至 50 ms）与 wait-for 等待环具名拒绝、`documentRetentionMs`；`@earendil-works/pi-env` 随 release 发布。
- **v1.4.0**：新增 `sleeping` 活跃状态（`sleepUntil` / `onWake` / `wake()`、SQLite schema v2、`MAX_TIMER_DELAY` 移至 `src/timers.ts`）；初版 crash-loop guard 采用 park + `blocked.reason = "restart_limit"` 机制。
- **v1.5.0（34 条 Breaking 重写）**：(A) 提交模型改为 `Storage.commit(batches, receive, ctx)` + `CommitResult`、`commitWrites()`；(B) 删除 `watchEvents()` 及同步 state getter，转为渲染状态与 50/100 滑动窗口 `ConversationView`；(C) 跟随 Chord 新 tagged `WatchCall`（`retired` 变为字段）、`observeCommits()`、`WatchChange` 改名 `FileChange`；(D) 引入 `CommitPersistence` deferred 流式落盘（默认 `persistWithinMs = 1000 ms`）；同时取消 crash-loop park，改为达 `restartLimit` 直接终态、`pi.live` 保留 `runFailure`、`afterTool` 覆盖全部结果与 `unoffered` 调用。
- **v1.5.1–v1.10.0**：`CommitResult` 改为 tagged union（`kind: "stored" | "refused"`）；SQLite 迁至 schema v3（纯文本索引字符串）；新增第 5 个存储后端 `StoreStorage`（基于 Chord v2 `Store` 的 `commitSeries`）；落地完整可挂起工作体系——Signals（`signals.ts`、`SubmissionSettled`）、可挂起工具 `ToolPark`（`parks.ts`、`docs/suspendable/`）、`beforeTool` Gates、`JoinPolicy` 新增 `"any"`、`onYield`/`afterTools`/`afterRun` hooks 经 `hookTask()` 启动子任务、`pi.tool` 升至 v5 并支持 `pendingNamespaces`；`pi-env` 落地为 `apps/p2`、`apps/p4`、`apps/p4-mac` 真实依赖。
- **v1.11.0**：`Conversation.abort()` / `ConversationHandle.abort()` 返回 `{ withdrawn }`（Breaking）；新增 codemode parking（`#12026` + `pi.codemode.deadline`）、`ToolRegistration.subject(args, outcome?)`、`onRunEnd()` 只读钩子、`HookApi.agent(context)` 与 `recordUsage()`。
<!-- /archive -->

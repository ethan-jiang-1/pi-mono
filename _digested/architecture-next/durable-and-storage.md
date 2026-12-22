# durable（Pico5）与存储后端：会话事实层与持久 Harness 运行时

如果 Agent 会话只能在进程活着时算“运行中”，一旦发生崩溃、重启、人工审批等待或 Cloudflare DO 驱逐休眠，就会在“重复发请求”与“静默丢进度”之间左右为难。`@earendil-works/pi-durable` 把一次会话里的每条记录、任务、文档与挂起信号定义成**可原子提交的持久事实层**，并用 5 套一致性验证的存储后端承接不同宿主。

![Durable 持久会话：Group Commit、可挂起任务与 5 存储后端](figures/durable-five-backends.svg)

先记住四条最容易误解的边界：

- **“只可见已提交态”有一个显式例外**：逻辑状态与 document 更新只在存储提交成功后发布；流式回答与工具输出默认走 `progress.persistWithinMs`（1,000 ms）延迟落盘——watch 立即看到更新，代价是崩溃最多丢失约 1 秒流式文本（设 `0` 可恢复逐条落盘）。
- **连续崩溃不会无限重试挂起**：`settings.restartLimit` 默认 5，达到上限直接终止为可观测的 `restart_limit` 终态；在飞模型请求崩溃后计入重试次数而非静默重发。
- **SQLite schema v3 改存纯文本索引**：`tasks.kind`、`submissions.request_id`、`documents.kind/key_value` 不再存 JSON 字面量（手写 SQL 写 `'pi.tool'` 而非 `'"pi.tool"'`），且新库拒绝被旧代码打开。
- **`packages/durable` 仍标注 Experimental 且独立于 CLI**：`packages/coding-agent` 不依赖 `pi-durable`，`pi-durable` 也不依赖 `typebox`（校验统一走 `pi-schema`）；workspace 消费者精确 3 个（`env`、`apps/p2`、`apps/roam`）。

---

## 深水区：规范不变量、5 后端、可挂起任务与子系统

> `@earendil-works/pi-durable`（`packages/durable/`）是 Pi 的持久会话事实层与任务运行时（`packages/durable/README.md` 仍保留 Experimental 横幅）。
>
> **依赖与消费边界（硬事实）**：workspace 内部依赖全部锁步 pin 当前版本——`@earendil-works/chord`、`@earendil-works/pi-ai`、`@earendil-works/pi-codemode`、`@earendil-works/pi-schema`、`@earendil-works/pi-telemetry`；外部依赖为 `@earendil-works/pi-images`（`0.1.1`）、`@silvia-odwyer/photon`（`0.3.3`）与 `diff`（`8.0.4`），**无 `typebox` 依赖**（参数与结构化输出校验统一走 `pi-schema`）。Workspace 消费者精确 **3 个**：`packages/env`、`apps/p2`、`apps/roam`（均 pin 当前锁步版本）；**`packages/coding-agent` 不依赖 `@earendil-works/pi-durable`**。

## 它解决什么问题

「一次会话里究竟发生了什么」必须有不依赖进程存活的**事实定义**：什么构成一次原子提交、哪些状态对外可见、进程崩溃或 fork/abort 后哪些记录有效。`@earendil-works/pi-durable` 将这套规则沉淀为 normative 规范（`packages/durable/docs/spec.md`，**7,743** 行）与完整运行时（`packages/durable/src/` 共 **116** 个 `.ts`，其中 `src/harness/` **27** 个文件；测试 **118** 个文件），覆盖持久会话状态机、5 个存储后端、执行环境契约（`ExecutionEnv`）、确定性重放代码执行（`codemode`）与跨宿主 WASM 图像处理（`images`）。

## 事实契约与核心模型（`packages/durable/docs/spec.md`）

规范核心声明：

> "A Session atomically commits immutable entries, full task records, and Chord-tracked documents. Only committed state is observable."

8 条核心不变量（`spec.md` §1）：

1. 一次 Session commit 原子覆盖 records 与 documents；
2. document 更新**只在 storage commit 成功后发布**（无 volatile 发布路径）；
3. 所有对外可见的进度都是持久的；
4. 外部副作用不进入 mutation transaction；
5. entry 与全局 ID 不可变、不复用；
6. document draft 在事务回调结束后整体吊销（写入 draft 的值按值拷贝且必须为 strict JSON）；
7. mutation line 保证决策串行且不暴露未落盘状态（在 group commit 下逻辑提交可与存储 I/O 重叠，通过键级栅栏与 outcome fence 保持语义等价）；
8. 不确定的 storage 失败对 Session 是 fatal，必须重开恢复。

核心记录与文档（`packages/durable/src/types.ts`、`packages/durable/src/index.ts`）：

- **记录类型**：全局递增 `Id` / 单调提交序号 `Seq`（`ROOT_CONVERSATION_ID = 1`）、`ConversationRecord`（fork 源与 owner 边）、`EntryRecord`（不可变 transcript 事件，分离 model-facing `model`（`readonly model?: readonly Message[]`）与 app-facing `data`，含 `edits: ContextEdit[]` 与 `head` 标记）、`TaskRecord` / `TaskState`、`SubmissionRecord`（按 `requestId` 会话内去重，事务形式提交为 `admit(tx, draft)`）、`DocumentRecord`（incarnation ID + `kind`/`key` + `createdAt`/`retiredAt` + session/conversation/task scope）。
- **内置文档**：`AgentDoc`（`pi.agent`，含每会话 compaction 配置）、`ProviderDoc`（`pi.provider`，scope conversation、`fork: "initial"`，每会话持久化 UUIDv7 供 provider prompt-cache 亲和，legacy 会话首次请求前自动补写）、`InboxDoc`（`pi.inbox`）、`UsageDoc`（`pi.usage`）、`LiveDoc`（`pi.live` v4，含 `runFailure`、`compactionFailure` 与带 `from`/`at` 的 `retry`）、`NestedCallDoc`。所有 `defineDoc`/`defineDocFamily` 均须显式声明 `checkpointWhen`。
- **视图与观察**：观察与监听接口统一使用 Chord 的 tagged `WatchHandle<T>` / `WatchCall<T>` / `WatchEnd`。`Conversation.watch(context, window?)` 返回窗口化的 `ConversationView`（默认最新 50 条、上限 100 条，超出折叠并维护 `before` 游标），由 `ConversationTranscript` 负责前端分页与断线缺口回填；任务树视图经 `Harness.watchTaskGraph()` / `observeTaskGraph()` 订阅。

## 5 个存储后端与 Group Commit

Durable 当前内置 **5 个存储后端**，全部通过 `registerStorageConformance`（`packages/durable/src/testing/storage-conformance.ts`）一致性套件校验：

| 后端 | 导出子路径 | 实现位置 | 核心特性与 Schema |
|---|---|---|---|
| **Memory** | `./storage/memory`（亦从根导出） | `packages/durable/src/storage/memory.ts` | 进程内参考实现；`prepareCommit()` 先 clone + freeze 校验以模拟序列化所有权边界；状态索引覆盖 `sleeping` |
| **IndexedDB** | `./storage/indexeddb` | `packages/durable/src/storage/indexeddb.ts` | 浏览器端后端；每次 `commit()` 走单个 `readwrite` 事务，支持前缀拒绝语义，底层 `DOMException` 整体回滚 |
| **JSONL** | `./storage/jsonl`、`./storage/jsonl/node` | `packages/durable/src/storage/jsonl/` | 追加目录 + sidecar 回收；支持 `{ readOnly: true }` 只读打开（旁观另一进程写入、跳过断行不截断文件）；`fsync: true` 时在确认标记落盘前通过 `FileSystem.flushDir` 刷目录项，防掉电丢 sidecar 文件名 |
| **SQLite** | `./storage/sqlite`、`./storage/sqlite/node`、`./storage/sqlite/cloudflare` | `packages/durable/src/storage/sqlite/`（**10 文件**）+ `@earendil-works/chord/sqlite` | Durable 保留存储语义、多行批写与迁移，底层可移植 `SqliteDatabase`/`SqliteExecutor`/串行队列/迁移 runner 下沉至 Chord；支持 `prefix` 共库与 Cloudflare DO；**schema v3**（`plainIndexedStrings`） |
| **StoreStorage** | `./storage/store` | `packages/durable/src/storage/store/`（**7 文件**） | 构建在 **Chord store** 之上的 `Storage` 实现；每次 `commit()` 经 `ChordStore.commitSeries()` 走单次后端事务，按 owner 名认领表与文档命名空间，多 Session 可共享同一 Chord store；`publishing()` 挂入宿主 `batch.within(...)` |

### SQLite 后端架构与 Schema v3

`packages/durable/src/storage/sqlite/` 包含 **10 个文件**，职责清晰分层（底层驱动与迁移执行器位于 `packages/chord/src/sqlite/`）：

- 入口与宿主封装：`index.ts`（子路径聚合导出）、`database.ts`（re-export Chord 的 `SqliteDatabase`/`SqliteExecutor`/`SqliteValue`）、`node.ts`（`openNodeSqliteStorage`）、`cloudflare.ts`（`openDurableObjectSqliteStorage`）；
- 存储语义与批写引擎：`storage.ts`（`SqliteStorage` 读写、关闭语义及使用 Chord `BOUND_LIMIT` 的扫描）、`commit.ts`（单次 `commit()` 预读全部检查态、内存推演前缀拒绝并合并落盘）、`statements.ts`（多行写入语句：普通行打包为单参数 `json_each(?)`，大文本分列绑定多行 `VALUES` 避免二次转义）、`rows.ts`（记录与文档地址列映射）、`schema.ts`（表/索引名与前缀校验）、`migrations.ts`（v1–v3 迁移脚本）。

Schema 演进与硬约束（迁移 runner 带版本上界守卫，新库拒绝被旧代码打开）：

- **v1 → v2**：重建 `tasks` 表放开 `status` 的 `CHECK` 约束以容纳 `sleeping`，打开即自动迁移；
- **v2 → v3（`plainIndexedStrings`）**：索引字符串（task `kind`、submission `request_id`、document `kind`/`key_value`）从 JSON 字符串字面量改存**纯文本**（手写 SQL 写 `kind = 'pi.tool'` 而非 `'"pi.tool"'`）；迁移前先以 `CHECK` 拒绝 lone surrogate 与 NUL，写入边界同样拒收非法字符。对应的 `StoreStorage` 同步将 `tasks`/`submissions` 表迁至 v2，并在每次打开时无提交地原地重写旧版本写入 `chord_documents` 的文档地址。

### Group Commit 与 Deferred 进度写入（`packages/durable/docs/group-commit.md`）

1. **多批次 `Storage.commit(batches, receive, context)`**：取代旧单批接口，一次提交可打包多条逻辑 commit（每条保持独立 `seq` 与原子边界，后续批次的检查可见前置批次写入）。遇到 Durable 自身规则拒绝时，该批次及之后不落盘、其前置批次提交持久化，返回 tagged `CommitResult`（`{ kind: "stored", stored } | { kind: "refused", stored, refused }`）；I/O 或驱动错误则整批 reject 并触发 `SessionFailed`。Session 通过键级 unpublished write set（覆盖 `task:`、`owned:`、`roots`、`intent`、`conv:`、`entry:`、`entry-append:`、`sub:`、`req:`、`doc:`、`docscope:`、`*`）与 outcome fence（上限 `MAX_OUTSTANDING = 256`）实现「逻辑回调与存储 I/O 重叠、对外零可见未落盘态」，在 32 并发会话 4 ms 延迟基准下吞吐从 26.8 runs/s 提升至约 250 runs/s。直接写入单批的测试使用 `@earendil-works/pi-durable/testing` 的 `commitWrites()`。
2. **Deferred 进度提交（`settings.progress.persistWithinMs`）**：流式回答与运行中工具输出采用延迟持久化——watch 与 `ConversationView` 立即看到更新，存储层则随下一次读取 `pi.live` 的提交合并写入，最迟不超过 `settings.progress.persistWithinMs`（默认 1,000 ms）。32 并发流 SQLite 基准下，并行工具回合存储事务数降约 5.7×、磁盘写降约 2.9×，长回复事务数降约 27×、磁盘写降约 9×；代价是崩溃最多丢失约 1 秒流式内容（设为 `0` 可恢复逐条落盘）。`observeCommits()` 仅在真正落盘后收到通知。

## Task 运行时、可挂起工作与 Cloudflare DO 唤醒

### 状态机、崩溃终止与宿主时钟

- **6 态状态机**：`pending | running | waiting | sleeping | completing | terminal`。任务通过 `runtime.sleepUntil(until, checkpoint, context)` 或从 `commit()` 返回 `{ status: "sleeping", until?, signals?, checkpoint }` 休眠，期间不占 invocation、跨重启存活；相位内非持久节拍使用 `setTimer(cb, delayMs)`。
- **Crash-loop 终止（`restartLimit`）**：`settings.restartLimit` 默认 5（`DEFAULT_RESTART_LIMIT`），`TaskRecord.restarts` 在 open 恢复时累加。连续被截断达到上限的任务**不再阻塞挂起，而是直接终止为可观测的 `restart_limit` 终态**：tool 调用输出诊断码 `restart_limit` 并以 `{ reason: "restart_limit" }` 失败；compaction 写入 `pi.live.compactionFailure`；generation 以 `pi.live.runFailure`（`reason: "restart_limit"`）结束运行并将输入结算为 `unanswered`；扩展自定义任务以 `faulted`（`{ reason: "restart_limit" }`）结束并上报 `task_faulted` / `task_interrupted`。需要重跑时由调用方重新提交或调高 `restartLimit`。同理，进程崩溃时仍在飞的模型请求与 deferred poll 不再静默重发，而是计入 `settings.retry` 失败次数（重试耗尽则以 `interrupted` 结束运行）。队列失败策略由 `settings.afterFailedRun`（`keep` 默认 / `continue` / `withdraw`）控制，单个输入亦可声明 `onAbort: "keep"` 穿越 abort。
- **宿主时钟与 Cloudflare DO `onWake`**：`HarnessOptions.setTimer` 与 `now` 将休眠、进度节流与回收接入宿主时钟或测试假时钟。面向可被驱逐休眠的宿主（如 Cloudflare Durable Objects），传入 `onWake` 后 Harness 不自建睡眠定时器，而是在 `harness.wake()`（返回 `{ active, at? }`）变化时回调宿主更新 alarm；宿主在可能启动工作的入口前预置恢复 alarm，并在 `alarm()` 触发时调用 `harness.resume()`。Workers 环境下默认 `setTimer` 会拒绝仅用于释放内存的空闲定时器，避免阻碍 DO 休眠。

### 可挂起工具（`ToolPark`）、Signals、Gates 与 `hookTask()`（`packages/durable/docs/suspendable/spec.md`）

等待外部世界（人工审批、webhook、慢速子任务）无需占用常驻 invocation 或阻止宿主休眠：

- **`ToolPark`**：工具 `execute()` 返回 `Promise<ToolExecutionResult | ToolPark>`。`ToolPark` 为平铺 tagged union：`{ kind: "sleep", checkpoint?, until?, signals? }` 或 `{ kind: "wait", checkpoint?, on, policy }`（`JoinPolicy` 含 `"failFast" | "allSettled" | "any"`；`result` 无 `kind`）。停泊期间不占 invocation、不记 `wake().active`；唤醒后携带 `api.wake`（`WakeReason`: `time | expired | signal | tasks`）与 `api.checkpoint` 重跑 `execute()`；若停泊期间被 abort，调用 `cancel(args, api, context)` 清理外部资源。`durationMs` 跨停泊计入从任务首次 run 到结果的总时长。
- **Signals**：`defineSignal({ name, version, schema, migrate? })`（`packages/durable/src/signals.ts`）用 `pi-schema` 定义强类型 JSON 信号；外部通过 `harness.signal(taskId, token, key, value, context)` 或 `tx.signal()` 投递（返回 `delivered | duplicate | invalid | closed | not_found`）。信号持久化在任务 memo 的 `pi.signal.<name>/<key>` 下，早于睡眠到达也会保留并令随后睡眠立即唤醒；`readSignal()` 返回 tagged `SignalState`（`{ kind: "value", value } | { kind: "expired" }`）。`SubmissionDraft.notify: { taskId, key }` 在提交结算的同一 commit 内投递内建 `SubmissionSettled` 信号，是 subagent 工具停泊等待的基础件。
- **Gates、`hookTask()` 与生命周期扩展**：
  - `beforeTool` hook 可返回 `{ kind: "sleep", until?, signals? }` 在执行前停泊调用（审批 gate 位置），每次唤醒、registry 变更或重新打开都会完整重跑 `call` 阶段以反映最新策略。
  - `afterRun`、`afterTools` 与 `onYield` hooks 可通过 `hookTask()`（类型 `HookTask`）返回 `{ tasks }` 派生子任务。
  - **`Conversation.abort()` / `ConversationHandle.abort()`（Breaking）**：改为返回 `ConversationAbortResult`（`{ withdrawn }`），原子返回本次 abort 撤回的排队输入（`onAbort: "keep"` 不在其中），便于宿主把消息归还发送方。
  - **`onRunEnd(end, api, context)` 只读钩子**：在每次 run 结束提交发布后一个 microtask 调用（不 await、不持久化、throw 仅上报），用于观测 `answered` / `unanswered` 终态；`HookApi.agent(context)` 允许 hook 读取当前任务阶段的 agent 视图（offered/callable tools 与 extensions）。
  - **`recordUsage(tx, conversationId, bucket, key, usage)`**：导出给宿主补记无独立 entry 的开销（如 prompt cache 刷新）。
  - **`ToolRegistration.subject(args, outcome?)`**：纯函数返回调用作用对象摘要（上限 1,024 字符严格 JSON，超限/抛错则丢弃并记 `subject_dropped`）；嵌套成功调用额外接收 `outcome`；`write`/`edit` 默认声明 `{ path }` 以便脚本结束后仍保留变更文件列表。

### `pi.tool` v5、Pending Namespaces 与增量提示下发

- **内置任务与文档版本**：`pi.tool` 当前为 **v5**、`pi.generation` 为 **v3**、`pi.live` 为 **v4**（`retry` 携带 `from` 与 `at`），新库不可由旧版 Harness 打开。
- **Pending Namespaces 与多命名空间扩展**：
  - `Extension.namespace` / `Extension.namespaces` 声明代码模式命名空间，`ToolRegistration.namespace` 允许单工具覆盖所属命名空间（如一个扩展按 MCP server 分出多个命名空间）。
  - `ToolNamespace.pending` 标记工具仍在连接/抵达中的命名空间（如连接中的 MCP server）。`executeTool()` 的 `NestedCallOptions.namespace` 允许按命名空间调用工具：在命名空间处于 `pending` 期间调用会等待工具注册（最长 1 分钟），超时或最终无该工具则报 `tool_unavailable`；`NestedToolExecutionResult.structured` 标识 `structuredOutput` 是否来自工具自身结构化输出。
- **增量系统提示与工具声明**：准备请求时仅将变化的 prompt section 与工具声明写入 `pi.system`（工具差异经 `pi-ai` 的 `getToolStateChanges()` 计算），避免扩展重排触发全量提示重发与 prompt cache 失效；未打标签（`tag: false`）的 prompt section key 允许任意非空文本（如文件路径）。
- **Telemetry 与 Conformance**：`HarnessOptions.telemetry` 接入 `TelemetryContext`，`DURABLE_TELEMETRY_SCHEMA` 定义 `pi.durable.submit`、`pi.durable.phase` 及指标，phase span 自动透传至 `pi-ai`（见 [5.3 Telemetry](../agent/05-Infra/5.3_Telemetry_Layer.md)）；`./testing` 同时导出存储一致性 `registerStorageConformance` 与执行环境一致性 `registerEnvConformance`。

## Images 图像处理子系统（Photon + `@earendil-works/pi-images`）

Durable 的 `read` 工具与宿主应用（如 `apps/p2`、`apps/roam`）需要在与工具执行相同的跨宿主沙箱语义（Node / Cloudflare Workers / 浏览器）下对图片缩放与转码，因此图像处理子系统归属 durable（`packages/coding-agent` 不依赖 durable，而是直接依赖 `@silvia-odwyer/photon-node`）。

两套 WASM 处理器共享编码策略（`packages/durable/src/images/encode.ts`）与 Node worker 线程宿主（默认 `idleMs` 30 秒空闲回收，失败回退至调用线程），默认限额 `DEFAULT_IMAGE_LIMITS = { maxWidth: 2000, maxHeight: 2000, maxBytes: 4.5 MiB }`（`packages/durable/src/tools/image-processor.ts`）；入会话适配通过 `./images/fit`（入口图预算 **103**，原 102）与 `./tools` 的 `imageLimits(model)` 提供。

| 处理器 | 导出子路径 | 核心特性与性能特征 |
|---|---|---|
| **`@earendil-works/pi-images`（流式 WASM）** | `./images/pi-images`、`./images/pi-images/node`、`./images/pi-images/cloudflare` | `createPiImages` / `createNodePiImages({ worker, idleMs, onDropped })` / `createCloudflarePiImages`。按行流式处理 PNG、对 JPEG 按缩小尺寸解码进 area filter：**12 MP JPEG 缩至 2000×2000 约 0.2 s / 18 MiB 峰值内存**；实例在空闲后回收并通过 `onDropped` 通知宿主立即释放内存 |
| **Photon（Rust → WASM）** | `./images`、`./images/node`、`./images/cloudflare` | `createPhotonImages` / `createNodePhotonImages` / `createCloudflarePhotonImages`。同规格 12 MP JPEG 约 **1.4 s / 229 MiB 峰值**；支持 EXIF 方向纠偏，并校验真实字节与声明 MIME 一致性（APNG 转静态首帧，类型不符则重编码并记录 `convertedFrom`） |

## ExecutionEnv 执行环境契约层与 `packages/env` 对接

`ExecutionEnv extends FileSystem, Shell`（`packages/durable/src/env/index.ts`）是跨本地/远端/多平台的统一执行契约（全部操作返回 `Result` 而非抛错），`NodeExecutionEnv`（`packages/durable/src/env/node.ts`）为其本地参考实现：

- **文件原语与持久化**：除常规读写/列举外，提供 `openBinaryReader()`（句柄定位读、`noFollow`）、`openDirReader()`（分页列举）、`BinaryReader.scanLines()`（与整文件一致的解码/BOM 语义，导出 `LineScanner`/`rangeDecoder`/`StreamDecoder` 供外部 daemon 复刻）与 **`FileSystem.flushDir(path, context)`（必需成员）**——将目录名列表刷盘（POSIX 用 `O_DIRECTORY` + fsync，Windows 打开目录 flush，非目录报 `not_directory`），确保原子 rename 与 JSONL sidecar 在掉电后不丢失。
- **可选检索与监听**：
  - **`FileSystem.openFileSearch`**（可选，`FileSearch` / `FileSearchOptions` / `FileSearchResult`）：在后台遍历目录树的同时实时对已发现路径做模糊排序，面向 `@` 文件补全等交互场景；
  - `FileSystem.listFiles`（可选）：由 `packages/env` 的 `LocalExecutionEnv` 与远端 daemon 提供统一实现；
  - `FileSystem.watch()`（变化类型为 `FileChange`：`{ paths } | { overflow } | { error }`）：`NodeFileWatcher`（`packages/durable/src/env/node-watch.ts`）以原生事件触发防抖快照差分，规避 Windows 目录锁（默认 polling）与 macOS FSEvents 启动竞态（500 ms settle），目录预算 10,000（Durable 自身不调用 watch，供宿主加载配置/技能）。
- **Shell 执行**：`exec` 接受 `string | readonly string[]`（数组形式直接 argv spawn、不经 shell 解析；Windows 字符串命令通过 `git var GIT_SHELL_PATH` 定位 Git Bash 并经环境变量传递长命令）；`ShellExecOptions.window` 与 `ShellOutputInfo.skipped` 允许慢链路远端按调用方尾部窗口精确省略中间输出。

**与 `packages/env` 的关系**：依赖方向单向为 `packages/env → packages/durable`（`packages/env/package.json` 锁步 pin 当前版本的 `@earendil-works/pi-durable` 与 `@earendil-works/chord`），通过 `registerEnvConformance` 与差分测试保证 `RemoteExecutionEnv`（SSH + Rust daemon，含 Unix/Windows PTY 终端）与 `NodeExecutionEnv` 语义等价。`pi-env` 的本地状态与远端 SSH 部署目录遵循 `packages/env/docs/paths.md`（子目录在全平台统一小写，Windows 配置目录统一 `<home>\.config\pi`；由共享夹具 `packages/env/docs/platform-paths.json` 锁定）：

| 用途 | macOS | Linux / Android | Windows |
|---|---|---|---|
| SSH 远端部署二进制（`pi-env-<content hash>`） | `~/Library/Application Support/Pi/tools` | `~/.local/share/pi/tools` | `%LOCALAPPDATA%\Pi\tools` |
| `pi-env` 数据（注册、凭据、已装二进制） | `~/Library/Application Support/Pi/env` | `~/.local/share/pi/env` | `%LOCALAPPDATA%\Pi\env` |
| `pi-env` 状态与日志（`agent.log`、`status.json`） | `~/Library/Logs/Pi/env` | `~/.local/state/pi/env` | `%LOCALAPPDATA%\Pi\logs\env` |

Linux 下 `pi-env` 刻意不读取 `XDG_*` 环境变量，确保登录 shell、纯 `ssh host cmd` 与服务管理器访问同一套注册信息。完整的 `pi-env` 守护进程、协议与部署架构见 [`env-daemon.md`](./env-daemon.md)。

## Codemode 确定性重放层（`packages/durable/src/codemode/`）

`packages/durable/src/codemode/`（5 文件：`codemode.ts`、`describe.ts`、`index.ts`、`models.ts`、`output.ts`）是 Durable 独立的 journal 确定性代码执行层（与 `packages/coding-agent` 的 codemode 扩展相互独立）：

- **确定性重放与 Parking（`#12026`）**：脚本崩溃重启后从头重跑，宿主按 `pi.codemode.journal` 记录的交付顺序、VM call ID、时钟值与确认调用计数重放历史结果（嵌套工具结果来自 `NestedCallDoc`）。**codemode parking**：当脚本仅等待处于 `sleeping`/`waiting` 的 parked 嵌套调用时，VM 自动停机释放资源（`wake()` 非活跃、进程可退出），唤醒后回放 journal 并按 `endedAt`/call ID 续接；带 `timeout_ms` 的脚本配合 `createCodemodeExtension()` 注册的 `pi.codemode.deadline` 任务在原截止时间收尾。
- **直调诊断与路径修复**：当模型误将仅限脚本调用的工具当作直接工具调用时，`tool_unavailable` 报错指引其通过 `await tools.X(args)` 在 codemode 脚本内调用；`read`/`write`/`edit` 等文件工具保留前导 `@` 与 Unicode 空格路径（`#12758`），`read` 图片结果带文件名，`powershell` 默认注入 `POWERSHELL_TELEMETRY_OPTOUT=1`。
- **按需 API 发现**：脚本可调用 `api(...)` 查询命名空间签名、任意拼写的工具名或搜索（底层直接由 `@earendil-works/pi-codemode` 的 `discover()` 回答，`inlineBudget` 默认 0，不再把全部声明塞进提示词）；`discoveryCatalog(agent)` 允许子 agent 直接从父 agent 的 API 目录起步；支持 `ToolNamespace.pending` 并在命名空间连接期间允许脚本先发起 `<namespace>__<tool>` 调用。

## 锚点

- 规范与设计文档（`packages/durable/docs/` 共 4 篇 `.md`）：
  - `packages/durable/docs/spec.md`（**7,743** 行，normative 契约）
  - `packages/durable/docs/group-commit.md`（group commit、多批次 `Storage.commit` 与键级栅栏设计）
  - `packages/durable/docs/suspendable/spec.md` 与 `packages/durable/docs/suspendable/book.md`（`ToolPark`、Signals、Gates 设计与读本）
- `packages/durable/README.md`（Experimental usage guide，含 Cloudflare DO `onWake` 完整模式与 telemetry 说明）
- `packages/durable/package.json`：**22 条内容 exports**（`./images/fit` 入口图预算 **103**）+ `./package.json` 指针；npm 发布包不含 `docs/`
- `packages/durable/src/`：**116** 个 `.ts`（含 `harness/` **27** 个），测试 **118** 个文件
- `packages/durable/CHANGELOG.md`：逐版本记录至 `1.11.0`
- 关联文档：[`chord.md`](./chord.md)（Chord store 与 SQLite 底层驱动）、[`env-daemon.md`](./env-daemon.md)（`pi-env` 远端守护进程与路径布局）、[`schema.md`](./schema.md)（`pi-schema`）、[07-durable-tasks.md](../orchestration/07-durable-tasks.md)、[5.3_Telemetry_Layer.md](../agent/05-Infra/5.3_Telemetry_Layer.md)、[09-supply-chain-and-protocol-conformance.md](../test-strategy/09-supply-chain-and-protocol-conformance.md)

## 版本史

<!-- archive -->

- **v1.0.0 → v1.0.3**（[_change_log/0007](../_change_log/0007-v0.86.1-to-v1.0.0.md)、[0008](../_change_log/0008-v1.0.0-to-v1.0.3.md)）：`pi-agent-core` 旧 harness/pico3 与独立 `session-backends` 包删除，durable 成为唯一持久会话运行时；`src/env/` 扩张为带 conformance 的跨平台 `ExecutionEnv` 契约（argv exec、输出窗口、有界 reader、`scanLines`、watch）。
- **v1.2.0**（[_change_log/0009](../_change_log/0009-v1.0.3-to-v1.2.0.md)）：新增 `src/codemode/`、`src/tool-search/`、`src/images/`（Photon）；CBOR 协议线（`packages/protocol` `PROTOCOL_VERSION = 8`）与 `packages/client` 整体删除（`7472cda0d`），`packages/env` 改走自有分帧协议（`packages/env/docs/protocol.md`）；旧手交文档（`pico-v5-handoff.md` 等）删除。
- **v1.4.0**（[_change_log/0010](../_change_log/0010-v1.2.0-to-v1.4.0.md)）：新增 `sleeping` 持久任务状态（SQLite schema 升至 v2 不可回退）、`IndexedDbStorage`、宿主时钟与 `onWake`、`DURABLE_TELEMETRY_SCHEMA`；SQLite 驱动与迁移 runner 下沉至 `@earendil-works/chord/sqlite`。
- **v1.5.0 → v1.5.1**（[_change_log/0011](../_change_log/0011-v1.4.0-to-v1.5.0.md)、[0012](../_change_log/0012-v1.5.0-to-v1.5.1.md)）：移除 `typebox` 转向 `pi-schema`；重写 `Storage.commit(batches, receive, context)`（group commit）；新增 `StoreStorage`；进度写入改为 deferred（`persistWithinMs`）；`ConversationView` 窗口化并删除 `watchEvents()`；删除 `Harness.retryTask()` 改为 `restart_limit` 直接终止；JSONL 支持 `{ readOnly: true }`；`SqliteStorage.commit()` 改为多行批写。
- **v1.6.0 → v1.6.1**（[_change_log/0014](../_change_log/0014-v1.5.2-to-v1.6.0.md)、[0015](../_change_log/0015-v1.6.0-to-v1.6.1.md)）：落地可挂起工具（`ToolPark`、Signals、Gates、`hookTask`、`./images/fit`、`pi.tool` v4 / `pi.generation` v3）；v1.6.1 完成全 API tagged-union 扫荡（`CommitResult`、`ToolPark`、`Wrap`、`SignalState` 等）与 `admit(tx, draft)` 改名。
- **v1.7.0 → v1.8.0**（[_change_log/0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)、[0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)）：`FileSystem.flushDir` 成为必需成员；索引字符串改存纯文本（SQLite schema 3、`StoreStorage` `tasks`/`submissions` v2）；新增 `@earendil-works/pi-images` 流式 WASM 图像处理器。
- **v1.9.0 → v1.10.0**（[_change_log/0018](../_change_log/0018-v1.8.0-to-v1.9.0.md)、[0019](../_change_log/0019-v1.9.0-to-v1.9.1.md)、[0020](../_change_log/0020-v1.9.1-to-v1.10.0.md)）：codemode `api()` 与 `discoveryCatalog(agent)`、增量 `pi.system`（只发变更 section/工具）、`pi.live` v4（`retry.from`）、`FileSystem.openFileSearch`、`ToolRegistration.namespace`、未打标签 section 任意非空 key；v1.10.0 落地 pending namespaces（`ToolNamespace.pending`、`Extension.namespaces`、`executeTool` `namespace` 选项、`NestedToolExecutionResult.structured`、`pi.tool` 升至 **v5**）；`pi-env` 远端工具目录从旧 `~/.pi/mobile/tools/` 迁移至 `packages/env/docs/paths.md` OS 标准平台路径。
- **v1.11.0**（[_change_log/0021](../_change_log/0021-v1.10.0-to-v1.11.0.md)）：`Conversation.abort()` / `ConversationHandle.abort()` 返回 `ConversationAbortResult` `{ withdrawn }`（Breaking）；新增 codemode parking（`#12026` + `pi.codemode.deadline`）、`ToolRegistration.subject(args, outcome?)`、`recordUsage()`、`onRunEnd()` 只读钩子、`HookApi.agent(context)`、`POWERSHELL_TELEMETRY_OPTOUT=1`、codemode 直调报错指引、`@`/Unicode 空格路径修复（`#12758`）；`./images/fit` 预算 102 → **103**；`harness/` 27 文件、`spec.md` 7,743 行、118 测试。

<!-- /archive -->

# durable（Pico5）与存储后端：session 事实层的契约 + 接盘的运行时

> **本基线（v1.10.0）相对 v1.8.0 的变化**（详见 [_change_log/0018–0020](../_change_log/0018-v1.8.0-to-v1.9.0.md)）：codemode 脚本可用 `api(...)` 查命名空间、工具或搜索，`discoveryCatalog(agent)` 让子 agent 用父 agent 的 API 目录起步（v1.9.0）；只发送变化的 prompt section 与工具声明（v1.9.0）；`FileSystem.openFileSearch`（后台遍历 + nucleo 排序，v1.9.1）、`ToolRegistration.namespace`（一个扩展可分多个命名空间，v1.9.1）、未打标签的 prompt section key 可为任意非空文本（v1.9.1）；**pending namespaces**（`ToolNamespace.pending`、`Extension.namespaces`、`executeTool()` 的 `namespace` 选项，`pi.tool` 升到 **5**，`NestedToolExecutionResult.structured`，v1.10.0）。本页其余小节仍按 v1.8.0 的口径叙述，读时按版本对照。

> v1.2.0 时 durable 的定位是"进程内被 coding-agent 消费的运行时与契约上游"；v1.4.0 起多了两条硬约束：**等待变成持久任务状态**（`sleeping`，SQLite schema 升到 2 且不可回退），以及 **SQLite 驱动下沉到 `@earendil-works/chord/sqlite`**（durable 只剩存储语义与自有迁移）。契约本身（原子提交、record 类型、storage backends、ExecutionEnv）不变；但 `Storage.commit()` 在 v1.5.0 被重写：一次存一组 batch 并返回 `CommitResult`，watch 也从事件流换成 `ConversationView` 窗口 + `observeCommits()`。v1.7.0 只有一个空的 changelog 节；v1.8.0 又加两条：**`FileSystem.flushDir` 成为必需**、**索引字符串改存纯文本**（SQLite schema 3）。
>
> **三条存储层变化**（sync-0011，详见 [orchestration/07](../orchestration/07-durable-tasks.md#v150-的四组重写)）：
> 1. **`Storage.commit(batches, receive, context)`** 取代 `commit(writes, adopt, context)`；每个 batch 各自一个 seq、各自原子，检查看得到前面的 batch；首个被拒的 batch 不入库而其前的入库；其他失败整体 reject。（`packages/durable/src/types.ts:1340-1346`）
> 2. **`StoreStorage`**：Durable 的 `Storage` 落在 Chord v2 的 store 上，每次 Session commit 经 `ChordStore.commitSeries()`（v1.5.1 起 `chord/src/next/` 升为 `chord/src/store/`；`SeriesResult` 自 1.6.1 是 tagged union `{ kind: "stored" | "refused" }`）走一次后端事务。
> 3. **进度写入 deferred**：`settings.progress.persistWithinMs`（默认 1,000 ms）决定流式内容最迟何时落盘；SQLite 事务少约 5.7×，代价是崩溃最多丢约 1 秒流式内容。
>
> **sync-0012–0015（v1.5.1→v1.6.1）四轮增量**：v1.5.1 加 `Tx.submission(id)`、按会话 compaction 设置（`configure({ compaction })`）、JSONL `{ readOnly: true }` 打开、`SqliteStorage.commit()` 成本下调；v1.6.0 落地**可挂起工具**（ToolPark/Signals/Gates/Hooks 派生任务，见下文专节；`pi.tool` v4 / `pi.generation` v3，新库不可被旧 Harness 打开）；v1.6.1 全 API **tagged-union 扫荡**（`CommitResult`/`ToolPark`/`Wrap`/`SignalState` 等改 `{ kind: ... }`，`submit(tx, draft)` 事务形式改名 `admit(tx, draft)`）。变更史：[_change_log/0012–0015](../_change_log/0012-v1.5.0-to-v1.5.1.md)。
>
> **sync-0016–0017（v1.6.1→v1.8.0）**：v1.7.0 只透传 `Usage.imageOutput`，无 changelog；v1.8.0 两条 Breaking + 一条新增——`FileSystem.flushDir(path, context)`（目录名落盘，`flushFile` 只刷内容；POSIX 用 `O_DIRECTORY` + fsync，Windows 打开目录 flush；非目录报 `not_directory`），索引字符串（task kind、submission requestId、document kind/key）存**纯文本**而非 JSON 字符串字面量（`SqliteStorage` 迁到 schema 3、`StoreStorage` 的 `tasks`/`submissions` 迁到 2，手写 SQL 改 `kind = 'pi.tool'`），以及 **pi-images** 第二图像处理器（`/images/pi-images` 三个子路径）。变更史：[_change_log/0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)、[0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)。

## 它解决什么问题

"session 里发生了什么"必须有一个不依赖任何进程存活的**事实定义**：什么是一次提交、什么状态对外可见、fork/abort 后哪些记录有效。`@earendil-works/pi-durable` 把这些写成 record contracts 和一条 normative spec。

v1.0.0 起它不再只是契约层：pi-agent-core 的 harness/session/pico3 被删除后，durable 成为**唯一**的持久会话运行时。src 从 13 个文档壳文件长到 60 文件（+51.2k 行）；v0.86.x 的独立后端包 `session-backends` 也被它吸收。v1.0.0→v1.0.3 的增长点几乎全在**执行环境契约层**（`src/env/`），v1.0.3→v1.2.0 新增 `src/codemode/`、`src/tool-search/`、`src/images/`（82 文件）。

**v1.2.0→v1.4.0 再增长到 85 文件**（97 个 `.ts`）（108 文件被改，+7,966/−2,203）。这一轮不是加能力面，而是**改运行时语义**：sleep/wake、crash-loop guard、假时钟、IndexedDB 后端、telemetry；同时把 sqlite 驱动整体移交 chord。叙事仍是"会话事实层 + 执行环境契约层 + 确定性代码执行层"，但"等待"从实现细节变成了契约的一部分。**v1.8.0 时 `src/` 有 113 个 `.ts`**（v1.6.1 之后新增 pi-images 与缓存相关文件）。

## 契约（硬事实）

公开 API 面已不小（`packages/durable/src/index.ts`，250 行）：`Harness` + `createRegistry` + `defineTask`/`defineExtension`/`defineTool` + 内置 docs（`AgentDoc`/`InboxDoc`/`UsageDoc`/`LiveDoc`/`ProviderDoc`/`ConversationView`）+ 全套 record 类型 + `MemoryStorage`。`ProviderDoc`（kind `pi.provider`，`src/harness/provider.ts:12`）是 provider 侧会话身份：scope conversation、**fork: "initial"**（每个 fork/子会话拿到全新 UUIDv7 而不是继承父身份），请求前经 `ensureProviderSessionId` 惰性读取，无该文档的 legacy 会话在首次请求前做一次 migration commit 回填。subpath exports：`./env`、`./env/node`、`./tools`（内置 `CodingTools` 扩展：read/write/edit/bash；另有 `createPowerShellTool`（`src/tools/bash.ts:168`），跨平台 argv exec 形式，**不自动安装**）、`./storage/memory|jsonl|jsonl/node|sqlite|sqlite/node|indexeddb`、`./testing`（storage conformance + **env conformance**）（`packages/durable/package.json`）。依赖：chord、pi-ai、pi-codemode、**pi-schema**、pi-telemetry 与包同版本精确 pin，外加与包版本无关的外部包——`@silvia-odwyer/photon`（Photon 图像）与 **`@earendil-works/pi-images` 0.1.1**（v1.8.0 的第二图像处理器）。**`typebox` 已从依赖中移除**——校验改由 `pi-schema` 承担。subpath 还包括 `./codemode`、`./tool-search`、`./images`、`./images/node`、`./images/cloudflare`、**`./images/pi-images`、`./images/pi-images/node`、`./images/pi-images/cloudflare`**、`./storage/sqlite/cloudflare`。

**真正的规范是 `packages/durable/docs/spec.md`（7,351 行，normative；前身 `docs/pico-v5.md` 在 1.0.0 发布整形 eaa8b0d06 中改名，npm 不再随包发布 docs/）**，开头引用块即核心规则：

> "A Session atomically commits immutable entries, full task records, and Chord-tracked documents. Only committed state is observable."

关键不变量（§1，`spec.md:46`，v1.4.0 为 8 条）：

1. 一次 Session commit 原子覆盖 records + documents；
2. document 更新**只在 storage commit 成功后发布**（没有 volatile 发布路径）；
3. 所有可见进度都是持久的；
4. 外部 effect 不进 mutation transaction；
5. entry/ID 不可变不复用；
6. **document draft 在事务回调结束后整体吊销**（写入 draft 的值按值拷贝且必须是 strict JSON）；
7. mutation line 持有直到 storage settlement 与 committed-state adoption 完成（commit/close observer 只同步捕获不可变状态，用户回调 off-line 后跑）；
8. **不确定的 storage 失败对 Session 是 fatal**，必须重开。

章节地图：terms/invariants（§1）、core records（§2）、documents（§3）、transactions（§4）、tasks（§5）、submissions and inbox（§6）、**extensions/hooks/tools/system prompt**（§7，新增）、built-in tasks（§8）、document observation 与 Chord（§9）、storage contract（§10）、backends（§11：Memory/SQLite/JSONL **三个都已实现**，不再是前瞻）、API footguns（§12）、non-goals（§13）。

### Record 类型（`src/types.ts`，1,495 行）

- `Id`/`Seq`：session 全局数字 ID / 单调 commit 序号；`ROOT_CONVERSATION_ID = 1`（`types.ts:40`）。
- `ConversationRecord`：fork 源（`parent.conversationId` + `at`）与 owner 边（授权/子树 abort）。
- `EntryRecord`：不可变 transcript 事件；model-facing `messages` 与 application-facing `data` 分离；支持 `edits: ContextEdit[]`（上下文覆盖）与 `head`（active context 起点）。
- `TaskRecord`/`TaskState`/`SubmissionRecord`（requestId 会话内去重）、`StoredError`（JSON-safe 错误快照）。
- `DocumentRecord`（`types.ts:707`，v1.0.3 时为 `:555`）：incarnation ID + `kind`/`key` + createdAt/retiredAt Seq + scope（session 级或 conversation 级，后者带 fork 语义）。
- `Storage`/`StorageWrite`/`Page`/`Cursor`：后端实现面。

### 运行时面（v1.0.0 主线，v1.4.0 改状态机）

- **task runtime**：`defineTask`（`src/tasks.ts:4`）；registry 持有内置任务 Generation/Tool/Compaction（`src/harness/registry.ts:10`），应用经 `createRegistry()`（`registry.ts:112-114`）创建——`Harness.open` 校验注册表缺内置任务即抛错（`src/harness/harness.ts:538-563`）。
- **状态机（v1.4.0 变更）**：`pending | running | waiting | sleeping | completing | terminal`（完整定义 `src/types.ts:599-641`；`:219` 只是 `NextTaskState`）。`sleeping` 是 v1.4.0 新增：任务结束 phase 但不持 invocation，`until` 到点后从 checkpoint 继续（v1.6.0 起 `until` 可选：一次睡眠可以只等信号）；`TaskGraphState` 加 `{status:"sleeping"}`（`harness/task-graph.ts:29`），`TaskInspection` 加 `{kind:"sleeping",until}`（`harness/types.ts:688`）。`completing` 是既有中间态，别漏。
- **等待 API（Breaking）**：`TaskRuntime.sleep()` 删除。替代是 `sleepUntil(until, checkpoint, ctx)`（`types.ts:324-330`）或从 `commit()` 返回 `{status:"sleeping",until,checkpoint}`（`:217-220,622-631`）；相位内的节拍用 `setTimer(cb, delayMs)`（`:312-317`，不持久）。
- **crash-loop guard**：`settings.restartLimit` 默认 5（`harness/types.ts:572-577`、`agent.ts:57`）；`TaskRecord.restarts`（`types.ts:681-686`）在 open 时计数（`scheduler.ts:381-419`），达限 park（`blocked.reason="restart_limit"`），`Harness.retryTask(id)` 放行（`harness/types.ts:823`）。
- **时钟与唤醒**：`HarnessOptions.setTimer`/`now`（`harness/types.ts:640-647`）让 sleep、progress 节流、idle 回收都跑在宿主时钟上；`Harness.wake()`/`onWake`（`:648-656,790-796`）让 Cloudflare DO 这类宿主体眠、靠 alarm 唤醒。
- **失败后的队列策略**：`settings.afterFailedRun`（`:566-571`）= `keep`（默认）/`continue`/`withdraw`。
- **结构化并发**：`TaskScheduler` 串行化于 Session line，任务/会话构成 ownership 树，abort 级联 + `completing` hold（`src/harness/scheduler.ts`，3,401 行）。
- **compaction**：`CompactionTask`（`src/harness/compaction.ts:112`）+ `selectCut`（`:279`）；`settings.compaction.modelOverrides` 按 `"provider/modelId"` 给不同窗口的模型配阈值（`harness/types.ts:516-521`）；默认策略在 `src/harness/agent.ts:20-38`。
- **extensions**：`defineExtension/defineTool/section/hook/wrapTool/wrapSection`（`src/harness/define.ts:6-43`）；1.6.0 起 `afterTools`/`onYield` 可返回 `{ tasks }` 派生任务、`beforeTool` 可 park 调用，`RunEndTask`/`runEndTask` 因此改名 **`HookTask`/`hookTask`**；1.6.1 起 `Wrap`/`onYield` 结果/`beforeCompact` 结果全部 tagged；安装制 registry：`install/uninstall` 按名替换/移除（`registry.ts:73-86`）；`Extension` 类型（`src/harness/types.ts:365`）。
- **documents**：`defineDoc`/`defineDocFamily` 现在**必须**给 `checkpointWhen`（`types.ts:78`，提交时直接调用而非可选链：`session/transaction.ts:868`）；内置 doc 分别用 `()=>true`（agent/provider/usage/inbox/live）与 `()=>false`（tool/codemode）。
- **telemetry**：`HarnessOptions.telemetry`（`harness/types.ts:611`）接 `TelemetryContext`；`DURABLE_TELEMETRY_SCHEMA`（`harness/telemetry.ts:50`）定义 `pi.durable.submit`/`pi.durable.phase` 与三个 metric，phase 的 span 会透传给 pi-ai 请求（`harness/generation.ts:224-231`）。见 [5.3 Telemetry](../agent/05-Infra/5.3_Telemetry_Layer.md)。
- **inbox/usage/view**：`InboxDoc`（`pi.inbox`，`src/harness/inbox.ts:21`）、`UsageDoc`（`pi.usage`，`src/harness/usage.ts:14`）、`ConversationView`（`src/harness/view.ts:25`；挂载表含 `ProviderDoc`）。
- **task graph view**：`Harness.watchTaskGraph()`/`observeTaskGraph()`（**`taskGraph()` 已删除**；`src/harness/harness.ts:378-385`），从 commit publication 推进 owner 边/status，并把 `blocked` 原因暴露出来（`task-graph.ts:38-46`）。
- **conformance**：`src/testing/storage-conformance.ts`（2,099 行）+ benchmark，经 `registerStorageConformance`（`runner.ts:13`）接入任意 Vitest/Jest 兼容 runner；第二条线 `src/testing/env-conformance.ts`（633 行，`registerEnvConformance`，`runner.ts:28`）验证执行环境，被 `pi-env` 的 conformance/ssh-external 测试直接消费。

### 可挂起工具与信号（v1.6.0 落地，1.6.1 改 tagged flat）

设计文档先于实现一个 release 落地（v1.5.2 的 `docs/suspendable/`）。核心：**工具的等待从任务睡眠下沉到工具自己会 park**。

- **ToolPark**：`execute()` 返回 `Promise<ToolExecutionResult | ToolPark>`（`harness/types.ts:466`；类型 `:265`，机制在 `harness/parks.ts`）。park 形态 v1.6.1 起 tagged flat：`{ kind: "sleep", checkpoint?, until?, signals? }` 与 `{ kind: "wait", checkpoint?, on, policy }`（1.6.0 changelog 展示的 `{ sleep: ... }` 嵌套形式已废；result 无 `kind`）。被唤醒后带 `api.wake`/`api.checkpoint` 重跑 `execute()`。
- **Signals**：`defineSignal({ name, version, schema, migrate? })`（`src/signals.ts`）定义类型化 JSON 值；`harness.signal(taskId, token, key, value, context)` 或 `tx.signal()` 从外部投递给活任务。睡眠可以只等信号（`until` 可选）；wait 可 `policy: "any"`（`on` 中任一任务结束即醒）。`SignalState` 1.6.1 起 tagged（`{ kind: "value" | "expired" }`）。
- **Gates**：`beforeTool` hook 可返回 `{ sleep }` 把调用在运行前 park 住（审批 gate 的实现位）；每次唤醒、每次 registry publication、每次 open run 都会**整体重跑 `call` 阶段**。
- **组合件**：`executeTool(name, args, context, { wait: false })` 返回 `{ taskId, result(context) }` 让工具 park 在嵌套调用上；`api.createTask()` 带 `key` 复用；`SubmissionDraft.notify: { taskId, key }` 在提交结算的 commit 里投递内建 `SubmissionSettled` 信号（subagent 工具 park 等待的基础件）。示例 38–46 随 1.6.0 入库（signals、问一个人、等 webhook、轮询、并行嵌套调用、等待的 subagent、审批 gate、yield 时 review、afterTools 任务）。
- **契约代价**：`pi.tool` schema v4、`pi.generation` v3——本版写的数据库**不可被旧 Harness 打开**（老任务 `task_too_old` 阻塞、无 `until` 睡眠当错误）；`durationMs` 语义变为从工具任务第一次 run 到结果（跨 park 总时长）。

### MemoryStorage 与 IndexedDB

`MemoryStorage`（`src/storage/memory.ts:237`）是 detached in-memory 实现：五类记录 + 按 status 索引 tasks、按 requestId 去重 submissions、documents 按 scope/addr 索引；`prepareCommit()`（`:268`）先 `clone + freeze` 再校验，刻意模拟 SQLite 编解码/JSONL 序列化的所有权边界。状态索引现在也包含 `sleeping`（`:250`）。

`IndexedDbStorage`（`src/storage/indexeddb.ts:378`，`static open(name, options?)` `:390`）是 v1.4.0 新增的**第四个**后端（浏览器），经 `./storage/indexeddb` 子路径导出，不进根 index。

## sqlite：durable 保留存储语义，驱动下沉到 chord

v0.86.x 时 SQLite 后端是独立包 `@earendil-works/pi-session-backend-sqlite-node`；1.0.0 整包删除，能力由 `packages/durable/src/storage/sqlite/` 以**异步可移植**架构重新实现（PR #10232 线：f3e68e8ea → cd0ba2fab → 77ac62f22 → ed391c4f0）。**v1.4.0 又把驱动整体移交给 `@earendil-works/chord/sqlite`**（`packages/chord/CHANGELOG.md:13`），durable 只剩"存储语义 + 自有 schema 迁移"：

- **durable 侧只剩四个薄文件**：`sqlite/storage.ts`（`SqliteStorage` 的读写、`close()` 两层语义、`admitRead` 计数）、`sqlite/migrations.ts`（durable 自己的 v1–v3 schema）、`sqlite/database.ts`（**1 行 type re-export**）与 `sqlite/node.ts`（转发）。
- **驱动在 chord**：`SqliteExecutor`/`SqliteDatabase` 契约（`chord/src/sqlite/database.ts`）、串行队列 + barrier、statement cache、`BEGIN IMMEDIATE` 事务、`wal_checkpoint(TRUNCATE)`、WAL/busy timeout 配置（`chord/src/sqlite/node.ts`）、`DurableObjectSqliteDatabase`（`cloudflare.ts`）、`validateSqliteSchemaPrefix`（`schema.ts`）。
- **迁移 runner 也在 chord**，带版本下界守卫：库的版本 > 代码支持版本直接抛 `SQLite schema version N is newer than supported version …`（`chord/src/sqlite/migrations.ts:34-36`）。这就是"v2 之后不能回退到 1.3.0"的实现点。
- **schema v2（v1.4.0）**：重建 tasks 表放开 status 的 CHECK 约束以容纳 `sleeping`（`storage/sqlite/migrations.ts:93`：建 `tasks_v2` → `INSERT…SELECT` → `DROP` → `RENAME` → 重建 5 个索引）。**打开即迁移**，没有 opt-in。
- **schema v3（v1.8.0）**：索引字符串（task kind、submission requestId、document kind/key）从 JSON 字符串字面量改为**纯文本**（`migrations.ts:120`；写前先用 CHECK 拒绝 lone surrogate / NUL），手写 SQL 从 `kind = '"pi.tool"'` 变 `kind = 'pi.tool'`。同一轮 `StoreStorage` 把自己的 `tasks`/`submissions` 表迁到版本 2，并在每次打开时重写旧版本编码进 `chord_documents` 的文档地址（无提交，每个副本各自重写）。
- **namespacing（v1.3.0）**：`SqliteStorage.open(database, { prefix })` 给每张表/索引加前缀，供"与宿主表共库"的场景；Cloudflare DO 适配器对同一 storage 对象协调操作。JSONL 后端：v1.5.1 起支持 `{ readOnly: true }` 打开（查看另一进程写的目录；可写打开在恢复时截断断行与未确认 sidecar 记录），其余不变（`storage/jsonl/storage.ts`；sidecar 回收见 spec §11.3）。

## ExecutionEnv：执行环境契约层（v1.0.3 大扩，硬事实）

v1.0.0 时 `src/env/` 只是"够 bash 工具用"的本地抽象；v1.0.3 一晚四连 feat 把它扩张成**带 conformance 的跨平台契约**，并沿这条线成为新包 `pi-env`（SSH 远程环境）的契约上游。接口面在 `src/env/index.ts`：

- **`ExecutionEnv extends FileSystem, Shell`**（`env/index.ts`, 按名检索）。`FileSystem` 覆盖 lstat/readdir/readFile/readRange/writeFile/appendFile/rename/mkdir/rm 等加上三个定位读/列举/watch 方法（见下）；**v1.8.0 起 `flushDir(path, context)` 是必需成员**（把目录名列表刷到磁盘，保证刚创建/改名的文件在掉电后仍在；`flushFile` 只刷内容；POSIX 用 `O_DIRECTORY` + fsync，Windows 打开目录 flush，非目录报 `not_directory`；旧 pi-env daemon 没有它会以 `not_supported` 打开失败）。`Shell` 只有 `exec` + `cleanup`，全部操作返回 `Result` 而非抛错。
- **argv exec**：`exec` 收 `command: string | readonly string[]`——字符串走环境 shell，数组直接 spawn 程序、**不经任何 shell 解析**（接口文档 `env/index.ts:358-372`；实现 `env/node.ts`，空 argv 报 `spawn_error`）。动机（spec §7）：宿主用数据（如文件名）拼命令时永远不必为某个 shell 做引号转义。
- **输出窗口**：`ShellExecOptions.window`（`:315`，v1.0.3 时为 `:266`；`ShellOutputWindow` `:322`：maxBytes/maxLines/minIntervalMs/bytesPerSecond）让环境知道调用方保留的尾部窗口，允许它省略窗口外的输出并经 `ShellOutputInfo.skipped`（`:347`）**精确报告省略量**（字节数/换行数/是否以换行结尾，`ShellOutputSkip` `:338`）。约束收得很紧：省略量必须比窗口多至少一字节或一行、后续输出全部在同一 chunk 送达——被省略的文本**永远不可能**进入保留尾部（spec `spec.md:2823-2839` 一带）。这是为慢链路（远程环境）设计的。
- **有界读**：`openBinaryReader()`（`:231`）对单个已打开普通文件定位读（文件被改名后读到的仍是打开时的那个文件，`noFollow` 拒绝末段符号链接）；`openDirReader()`（`:256`）目录分页列举（`DirReader.next` 契约 `:160-170`：中途消失的 entry 跳过）。`BinaryReader.scanLines()`（`:106`，未变；返回 `LineScan` `:140`）：环境内一次扫描定位并度量一段行，**解码语义与整文件解码完全一致**——实现（`LineScanner`，`env/line-scan.ts`）连同 `rangeDecoder()`/`StreamDecoder`/`startsWithBom`（`env/decode.ts`）一起从 `./env` 导出（`env/index.ts:376-377`），供其他环境（pi-env 的 daemon）复刻同样语义。
- **watch**：`FileSystem.watch()`（`:262`）；`WatchTarget`（`:111`）可以不存在、创建即变化、recursive + exclude hidden/names、不跟随子树内符号链接；`WatchChange = {paths} | {overflow} | {error}`（`:127`）；`FileWatcher.mode: "native" | "polling"`（`:129`）。spec 明确 "Durable itself never calls it"（`spec.md:2859-2860`）——这是给加载 instructions/skills 的宿主用的，不是 durable 自身。
- **NodeExecutionEnv**（`src/env/node.ts`）是本地 Node 参考实现：字符串命令在 Windows 上经 `git var GIT_SHELL_PATH`（Git 2.47+，v1.6.1 起）定位 Git Bash（不再误走 WSL `bash.exe`），argv 命令直接 spawn。
- **NodeFileWatcher**（`src/env/node-watch.ts:139`）的设计核心：**原生事件只触发防抖 rescan，变化 = 快照差分 + 事件路径**（类文档 `node-watch.ts:132-138`）——替换文件、改名父目录、带内容新建的目录，都不依赖平台发了什么事件；新目录在下次扫描**前**先装 watcher，装 watcher 前写进去的内容不会漏。平台差异内建：Windows 上原生 watcher 会让被监视目录保持打开、从而破坏 `rename(parent)`，模式选择默认 win32 取 polling（`node-watch.ts:174-186`）；macOS FSEvents 启动竞态（`fs.watch` 返回时流未 live、紧随其后的变化会丢）用装完 500ms 再 rescan 一次兜底（`FSEVENTS_SETTLE_MS`，`node-watch.ts:52`）。目录预算 `DEFAULT_MAX_DIRECTORIES = 10_000`（`:54`），超限报 `FileError "invalid"`。

这四批扩张（argv exec + 有界 reader、window/skipped、scanLines + BOM 语义、watch）在 `packages/durable/CHANGELOG.md` 的 [1.0.3] 段（`:147-150`）记为 **4 条接口级 Breaking**——全部是"自定义环境实现者必须实现"的接口义务。

### conformance 双线与 packages/env 的关系

- **env-conformance**（`src/testing/env-conformance.ts`，633 行）是 storage-conformance 之外的**第二条 conformance 线**：`registerEnvConformance`（`src/testing/runner.ts:28`）把任意 `ExecutionEnv` 实现接入同一套断言，含 watch 案例（缺失文件创建/替换/删除、祖先目录连带创建、父目录改名重建、exclude、close 幂等、watch 案例超时 30 s 以覆盖轮询延迟，`env-conformance.ts:124`、`:275-620`）。
- **依赖方向是 env → durable，反向不成立**：`packages/env/package.json` 依赖精确版本 `@earendil-works/pi-durable 1.5.0`（v1.4.0 时为 1.4.0），其 `watch.ts`/`errors.ts`/`remote-env.ts` 从 `pi-durable/env` 导入（`FileError`/`FileWatcher`/`WatchChange` 等）；durable 不依赖 pi-env。durable 出契约，pi-env（TS 客户端 `RemoteExecutionEnv` + SSH 上的 Rust daemon）做实现。
- **`RemoteExecutionEnv` 是 `ExecutionEnv` 的第二个官方实现**（`packages/env/src/remote-env.ts`，v1.2.0 起在 release 内）：工具的文件操作和命令执行整体搬到远端机器，而 Durable worker、存储与凭据留本地（`packages/env/README.md:3-4`）。合同是**语义等价**（`packages/env/docs/semantics.md`）：`RemoteExecutionEnv` 的结果必须等于 `NodeExecutionEnv` 直接跑在那台远端机器上的结果，只有错误消息文本允许不同——由 conformance（`packages/env/test/conformance.test.ts:4` import、`:17` 调用 durable 的 `registerEnvConformance`）与 differential（随机操作序列 + durable 工具，逐结果对比两个环境）双测试锁定，CI 跨 **5 OS 矩阵**（`env-daemons.yml` 的 8 目标交叉构建）跑，`env.yml` 的 `release-daemons` job 再在 **6 平台 runner** 上用发布构建实测（`env.yml:75-126`）。durable 侧每一步接口扩张（argv exec、window/skipped、scanLines 助手导出、watch）都在为这条消费线铺路。

### images 子系统（v1.2.0 新增）

durable 在 v1.2.0 长出了一个**图像处理**子系统，以子路径导出：`@earendil-works/pi-durable/images`、`/images/node`、`/images/cloudflare`。

- 核心是 **Photon**（Rust → WASM）图像管线：`createPhotonImages(wasm)`（`src/images/index.ts`），EXIF 方向自动纠正（`src/images/exif.ts`）。
- **三种宿主适配**：`/images/node` 把 Photon 放在 worker 线程里跑（`node.ts`，`idleMs` 默认 **30 秒**后回收，失败时回退到进程内）；`/images/cloudflare` 走 Wrangler 的 `CompiledWasm`（`cloudflare.ts`，注释明说其它 bundler 请直接用 `createPhotonImages()`）。
- **默认限额** `DEFAULT_IMAGE_LIMITS = { maxWidth: 2000, maxHeight: 2000, maxBytes: 4.5 MiB }`（注意定义在 `src/tools/image-processor.ts:11`，不是 `src/images/`）。
- 消费方式：`createCodingTools({ images })` 注入；**durable 的 `read` 工具因此能把图片作为 image block 返回**，而不是 `unsupported_image`（`src/tools/read.ts` 引用 `DEFAULT_IMAGE_LIMITS`）。v1.6.0 新增 `./images/fit` 子路径：入会话图像在存储前按目标模型限制适配（编码 agent 同款行为的 durable 侧导出）。
- **基线 v1.8.0 第二处理器 pi-images**：`createPiImages(module)`（`@earendil-works/pi-durable/images/pi-images`）、`createNodePiImages({ worker, idleMs, onDropped })`（`/images/pi-images/node`）、`createCloudflarePiImages()`（`/images/pi-images/cloudflare`），依赖外部包 `@earendil-works/pi-images` 0.1.1。它按行流式处理 PNG、对 JPEG 按缩小尺寸解码进 area filter：12 MP JPEG 缩到 2000×2000 约 0.2 s / 18 MiB 峰值（Photon 约 1.4 s / 229 MiB）。两个处理器共享一套编码策略（`src/images/encode.ts`）与 Node 线程宿主；Photon 的入口不变。v1.8.0 同时修了 Photon 的「声明类型与真实字节不符仍原样返回」：只有字节确实是声明的 inline 类型才原样返回，否则重新编码并在 `convertedFrom` 记声明类型。

**为什么放在 durable 而不是 coding-agent**：与 `ExecutionEnv` 同样的理由——图像编解码需要在**与工具执行相同的沙箱语义**下发生（浏览器/Worker/Node 三种宿主都要能跑），所以它是 durable 侧的能力面，coding-agent 通过 `createCodingTools` 消费。

### packages/env 的 v1.2.0 能力面（原页只写到 v1.0.3 合同层）

上一节讲的是 `ExecutionEnv` **合同**与 conformance；`packages/env` 作为它的官方远端实现，v1.2.0 起补齐了若干**此前缺失的能力**，本页旧文未覆盖：

**1. `listFiles` 在 env 侧有了实现（含本地实现）**

durable 只**声明**可选的 `ExecutionEnv.listFiles`（并有 conformance 用例），**实现**在 `packages/env`：

- `LocalExecutionEnv`（`packages/env/src/list-files.ts:84`，"同一个实现在本地和远端"）——`extends NodeExecutionEnv implements ExecutionEnv`，构造参数类型 `LocalExecutionEnvOptions`（`:74`，即 `NodeExecutionEnv` 的构造参数再加额外项）。导出见 `src/index.ts:11`。
- 远端路径经 daemon 的 list 操作；**旧 daemon 缺该能力时报 `not_supported`**（`list-files.ts:40`，官方文案 "The pi-env daemon does not list files; update it"），调用方据此回退到自己的遍历。

> 这一条修掉了本语料先前的一处**易误读**：`orchestration/07-durable-tasks.md` 提到 `ExecutionEnv.listFiles` 时只讲了 durable 侧的**声明**，读者会以为它没有实现。

**2. PTY / 交互式终端子系统（v1.2.0 新增）**

`openTerminal()`、`RemoteTerminal` 与 `TerminalForeground` / `TerminalOptions` 类型（`packages/env/src/index.ts:31`，实现 `src/terminal.ts`；daemon 侧 `daemon/src/pty.rs`）。

- `RemoteTerminal` 提供 `write` / `resize` / `close` / `foreground` / `exited`；写入按块（`WRITE_CHUNK = 1MiB`）切分。
- 对应 daemon 操作：`pty` / `ptyWrite` / `ptyResize` / `ptyForeground`；resize 走 SIGWINCH，关闭时按**进程组** kill。
- **仅 Unix**：Windows 上返回 `ENOTSUP`。

这是"远端跑交互式命令"的能力——远端 daemon 存在的意义之一，此前 corpus 完全没有记录。

**3. 平台名映射与 daemon 部署细节**

- `nodePlatform(info)`（`src/connection.ts:60`）把 daemon 上报的 `os`/`arch` 映射成 Node 风格的 `platform`/`arch`。
- 部署相关导出：`connectSsh` / `deployDaemon` / `detectPlatform` / `localDaemon` / `packagedDaemon` / `sshConnection` / `sshArguments`，以及主机密钥 API `scanHostKey` / `acceptHostKey` / `forgetHostKey` 与 `HostKeyUnknownError` / `HostKeyChangedError`、`SshError`（均在 `src/index.ts`）。
- **daemon 按内容命名部署**：装到远端 `~/.pi/mobile/tools/pi-env-<sha256 前 32 位>`，**每次启动前校验**；`ssh` 以 `BatchMode`、严格主机密钥校验（应用自己的 known-hosts 文件 + 固定 alias）、无任何转发运行（`packages/env/README.md`）。供应线视角见 [`../test-strategy/09-supply-chain-and-protocol-conformance.md`](../test-strategy/09-supply-chain-and-protocol-conformance.md)。

## codemode：确定性代码执行层（v1.2.0 新增，硬事实）

`packages/durable/src/codemode/`（5 文件，主体 `codemode.ts` 1,042 行）是 v1.2.0 新能力面。**注意：这与 `packages/coding-agent/src/extensions/codemode/` 是两套独立实现**——后者调用 `@earendil-works/pi-codemode` 包，前者是 durable 自己的 journal 式实现。不要把其中一个描述为另一个的迁移。

导出面（`src/codemode/index.ts`）：`createCodemodeExtension` / `createCodemodeTool` / `CodemodeStoreDoc` / `CODEMODE_TOOL_NAME` / `CODEMODE_MODULE_VERSION` / `DEFAULT_CODEMODE_INLINE_BUDGET` 与配套类型。

**核心问题**：session 可能在脚本执行到一半时崩溃重启，而脚本要调用工具（有副作用）。durable 的解法是**确定性重放**（`codemode.ts:10-15` 自述）：

- VM 只在宿主投喂结果时运行；同样的 start data + 同样的参数 → 同样的执行。
- 工具是**重放安全**的：重启后 `execute()` 再次运行、脚本从头开始，宿主按**上次交付的顺序**投喂它此前得到的结果，来源是写下的 journal。
- 嵌套调用各有自己的重放策略，其结果从 `NestedCallDoc` 取；重放完成后脚本继续**实时**执行。
- `pi.codemode.journal`：每个交付结果一条，按交付顺序记录 VM call ID、时钟值与确认的调用计数（`:20-29`）。重放时校验每个记录的计数，保证"某个 attempt 至多被放行到它最后记录的次数"。
- 成本自述：每个结果一次 journal commit + 一次 count commit，外加其嵌套调用自身的提交。

## 相关但独立的协议线（已删除）

- ~~**CBOR 协议线**：`packages/protocol` `PROTOCOL_VERSION = 8`~~：**该包与 `packages/client` 已于 v1.2.0 删除**（`7472cda0d`）。`src/protocol.ts`、`src/cbor/` 与 `connection.ts` 均不存在。durable 不再有 CBOR 协议消费者；其与 `packages/env` 之间的远程通信走 env 自己的分帧协议（`packages/env/docs/protocol.md`）。

## 锚点

- `packages/durable/docs/spec.md`（7,351 行，normative；§1 不变量、§7 执行环境契约、§11 backends——按节名检索，行号随版本漂移）
- `packages/durable/README.md`（1,157 行，experimental usage guide；`README.md:3` "Experimental" 横幅）
- `packages/durable/src/env/index.ts:388`：`ExecutionEnv`；`:212`：`FileSystem`（`flushDir` `:255`）；`Shell`/`exec`、`window`、`ShellOutputWindow`/`ShellOutputSkip`/`ShellOutputInfo`、`openBinaryReader`/`openDirReader`、`scanLines`、`watch` 均按名检索（行号随版本漂移）
- `packages/durable/src/env/node.ts:612`：`NodeExecutionEnv`；`:673-686`：argv exec 实现；`node-watch.ts:139`：`NodeFileWatcher`（设计说明 `:132-138`）；`:52/:54`：FSEvents settle 与目录预算
- `packages/durable/src/testing/storage-conformance.ts`（2,099 行）、`env-conformance.ts`（633 行）；`runner.ts:13/:28`：双 conformance 注册器
- `packages/durable/src/harness/provider.ts:12`：`ProviderDoc`；`:26`：`ensureProviderSessionId`；`view.ts:26`：`ConversationView`
- `packages/durable/src/tools/bash.ts:145/:168`：`createBashTool`/`createPowerShellTool`（后者不进 `CodingTools`）
- `packages/env/README.md:3-4`：远程执行定位；`packages/env/docs/semantics.md`：语义等价合同；`packages/env/package.json`：env → durable 依赖方向
- `packages/durable/src/types.ts:707`：`DocumentRecord`；`:40`：`ROOT_CONVERSATION_ID`；`:219`：状态集；`:330`：`sleepUntil`
- `packages/durable/src/storage/memory.ts:237`：`MemoryStorage`；`:268`：`prepareCommit`；`:250`：状态索引含 sleeping
- `packages/durable/src/storage/indexeddb.ts:378`：`IndexedDbStorage`（`open` `:390`）
- **sqlite**：durable 侧只剩 `storage/sqlite/storage.ts`、`sqlite/migrations.ts`（v1–v3：v2 重建 `:93`、v3 纯文本索引 `:120`）、`database.ts`（1 行 type re-export）、`node.ts`（转发）；驱动/队列/事务/迁移 runner 在 `packages/chord/src/sqlite/{database,node,migrations,schema,cloudflare}.ts`（版本守卫 `migrations.ts:36-39`）
- `packages/durable/src/harness/harness.ts:369-373`（`taskGraph`/`watchTaskGraph`）、`:538-563`（`Harness.open`）
- `packages/durable/src/tasks.ts:4`（`defineTask`）；`harness/define.ts:6-43`（extension 定义器）；`harness/registry.ts:73-86`（install/uninstall）、`:112`（`createRegistry`）
- `packages/durable/src/codemode/codemode.ts:10-29`：确定性重放设计自述与 `pi.codemode.journal`；`src/codemode/index.ts`：导出面
- `packages/durable/package.json`：subpath exports（含 `./storage/indexeddb`）；files 无 docs
- `packages/durable/docs/`：**只剩 `spec.md`**（`pico-v5-handoff.md`/`pico-v5-chord-usage.md`/`chord-delta-findings.md` 已于 v1.2.0 删除）
- 状态：experimental（README 横幅）；CHANGELOG 自 1.0.1 起逐版本记录，v1.4.0 段有 6 条 Breaking、v1.8.0 段有 2 条（`flushDir`、纯文本索引），v1.7.0 无条目

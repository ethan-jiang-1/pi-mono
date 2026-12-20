# 05 — 持久化事件流与状态机恢复测试：packages/durable 的断电与故障自愈验证

> **源码锚点**：
> - 核心持久化与状态机测试套件：`packages/durable/test/`（**109** 份 `.test.ts` 文件）
> - 跨后端通用一致性套件：`packages/durable/src/testing/storage-conformance.ts`（**2,045** 行，覆盖 **5** 个存储后端）
> - 跨环境通用一致性套件：`packages/durable/src/testing/env-conformance.ts`（633 行）
> - 多形态运行入口：`packages/durable/package.json`（常规 Vitest → 零保留复测 → `npm run test:store` → `npm run test:workers`）
> - 灾难恢复与压缩核心测试：`harness-generation-recovery.test.ts`、`harness-tools-recovery.test.ts`、`harness-tasks-recovery.test.ts`、`harness-blocked.test.ts`、`harness-compaction.test.ts`

---

## 一、架构背景：持久层与故障自愈测试的责任边界

在 Pi 的分层架构中，`packages/agent` 保持为极简循环核，而**会话持久化、任务图（Task Graph）、异步收件箱（Inbox）、可挂起工具、信号/门控与崩溃恢复全部集中在 `packages/durable`**。

面向生产环境的 Agent 面临的真正难题不是内存跑完一次 Happy Path，而是突发中断时的状态一致性：
- 流式生成或工具调用中途进程被 `kill -9`，重新打开存储后如何避免悬空任务或重复写入？
- 任务在循环崩溃（crash-loop）中如何有界终止而不是无限卡死会话？
- 长等待（外部审批、Webhook、子 Agent、定时唤醒）与延迟刷盘如何在不丢状态的前提下降低存储写入放大？
- 同一套状态机跑在 Memory、JSONL、SQLite、IndexedDB 与 Chord `StoreStorage` 五种后端上，如何证明语义完全等价？

`packages/durable/test/`（共 **109** 份 `.test.ts`）连同 `test-workers/` 构成了一套覆盖断电、故障注入、压缩分叉与多后端等价性的测试体系。完整 `npm test` 依次运行四道关卡：
1. 默认 `vitest --run`（`packages/durable/vitest.config.ts`，超时 120 秒）；
2. `PI_DURABLE_DOCUMENT_RETENTION_MS=0 vitest --run`（零文档保留期复测，确保逻辑不隐式依赖未清理文档缓存）；
3. `npm run test:store`（`packages/durable/vitest.store.config.ts`，把 25 份完整 Harness 测试的 SQLite 存储入口替换为 `StoreStorage` 原样复跑）；
4. `npm run test:workers`（`packages/durable/test-workers/vitest.config.ts`，在 Cloudflare `workerd` 中验证 Durable Object 唤醒与驱逐恢复）。

---

## 二、恢复测试：重开 Reconcile 与有界终态

`packages/durable/test/` 中的恢复套件通过代理拦截或直接截断存储，模拟进程在任意关键点崩溃：

```
[正常执行]
   │ 写入 commit（entry / task / document）/ 调工具 / 流式生成中
   ▼ 模拟进程崩溃（挂死 storage 代理或直接丢弃实例，不执行 close）
[丢弃进程内状态]
   │ 重新 Harness.open(同一 storage, ...)
   ▼ open 触发 TaskScheduler.open() reconcile：running -> pending，重建 abort/finalize 持有
[按 checkpoint 重跑，或对超限崩溃循环任务直接进入终态]
```

**关键语义**：`packages/durable` **没有 `harness.recover()` 公开 API**。恢复即重新 `Harness.open(storage, ...)`（内部由 `TaskScheduler.open()` 完成 reconcile）并在需要时调用 `resume()`。恢复也不是把半截响应拼回去“续传”，而是基于落盘 checkpoint 重新调度任务，由各 phase 函数决定如何推进（见 [4.1_AgentHarness.md](../agent/04-Harness/4.1_AgentHarness.md)）。

### 1. 三类基础崩溃恢复

- **生成中断恢复（`harness-generation-recovery.test.ts`）**：
  流式生成中途宿主崩溃时，重开后不再盲目重发在途请求——该次尝试按 `settings.retry` 计一次失败，已落盘的 partial 转为 aborted entry，下一次重试走退避等待（`pi.live.generation.retry`），重试耗尽则以 `pi.live.runFailure`（`reason: "interrupted"`）收敛；延迟轮询（deferred poll）在途中断则继续轮询原句柄而非重复提交。正常 `close()` 不消耗重试额度。
- **工具执行崩溃恢复（`harness-tools-recovery.test.ts`）**：
  工具返回前崩溃不会留下悬空 tool call；非 replay-safe 工具按 `abandonOnRestart` 级联中止（`reason: "restart"`），而**已进入挂起态（`ToolPark`）或尚未启动的调用在重启后会保留其 `abandonOnRestart` 子任务**；嵌套调用遵循 `NestedCallDoc` 重放语义。
- **任务拓扑图恢复（`harness-tasks-recovery.test.ts`）**：
  DAG 执行中途崩溃后，任务图完全从持久化 commit 重建，已完成节点结果保留、等待依赖保持合法状态。

### 2. Crash-Loop 有界终止（`harness-blocked.test.ts`，回归 `#11139`）

在早期的设计中，连续崩溃的任务曾被挂起（park）等待外部干预；现行实现已彻底移除人工 park/重试路径（无 `retryTask` 方法，也不再产生 `task_parked` 报告），改为**达到 `settings.restartLimit` 后明确终态收敛**：

| 任务类型 | 连续崩溃达 `restartLimit` 后的确定性终态 | 宿主上报事件 |
|---|---|---|
| 扩展自定义任务 | `outcome: { status: "faulted", error: { detail: { reason: "restart_limit" } } }` | `onReport`: `task_faulted`（`reason: "restart_limit"`） |
| 工具调用任务（`pi.tool`） | 产出含诊断码 `restart_limit` 的错误结果，任务以 `{ reason: "restart_limit" }` 失败 | `onReport`: `task_interrupted` |
| 生成任务（`pi.generation`） | 结束本轮 run，写入 `pi.live.runFailure`（`reason: "restart_limit"`），输入结算 `unanswered` | `onReport`: `task_interrupted` |
| 压缩任务（`pi.compaction`） | 失败并写入 `pi.live.compactionFailure` | `onReport`: `task_interrupted` |

关键边界断言：
- 正常 `harness.close()` 停掉的任务**不计入 `restarts`**，重开后可正常完成；
- 即使在 `abort` 处理器中连续崩溃达 `restartLimit`，任务也会进入 `faulted` 终态，不会把会话锁死；
- 若需重试失败工作，由调用方显式重新提交输入、重新触发 `compact()` 或新建任务（或在下次预留前调高 `restartLimit`）。

---

## 三、演进验证面：批提交、可挂起工具、存储升级与 Pending Namespaces

围绕 Durable 在生产并发与长任务场景的演进，测试套件新增了四组核心验证面：

### 1. Group Commit 与延迟进度持久化（v1.5）

- **测试文件**：`harness-group-commit.test.ts`、`harness-deferred-progress.test.ts`、`harness-live-deltas.test.ts`、`harness-view.test.ts`
- **验证不变量**：
  - `Storage.commit(batches, receive, context)` 将多个原子批次合并为一次存储事务或追加；任一批被 Durable 规则拒绝时返回 tagged `CommitResult`（`{ kind: "refused", stored, refused }`），前缀已接收批次保留且 `receive(index, seq)` 在 resolve 前同步有序回调；驱动或 I/O 异常则整批拒绝回滚。
  - 流式部分回答与运行中工具输出走延迟持久化（`PROGRESS_COMMIT`，受 `settings.progress.persistWithinMs` 控制，默认 1000 ms）：`watchDoc()` / `Conversation.watch()` 实时收到增量，但底层 `Storage` 合并到下一次触碰 `pi.live` 的提交或截止时间一并落盘，大幅削减 SQLite 事务与磁盘写放大。崩溃测试模拟任意时刻切断存储，断言最多丢失最后约 1 秒未刷盘流式内容，且在首次落盘前崩溃不留残缺 aborted entry。
  - 渲染与观察全面切换为状态驱动的带窗 `Conversation.watch(context, window?)`（默认窗口 `min: 50`、`max: 100`，带 `before` 游标）与 `ConversationTranscript`（事件流旧接口 `watchEvents()` 已移除）。

### 2. 可挂起工具（`ToolPark`）、Signals 与 Gates 恢复（v1.6）

- **测试文件**：`harness-tool-parks.test.ts`、`harness-signals.test.ts`、`harness-tool-gates.test.ts`、`harness-park-children.test.ts`、`harness-hook-tasks.test.ts`、`harness-sleep.test.ts`
- **验证不变量**：
  - **Signals（`defineSignal`）**：外部通过 `harness.signal(taskId, token, key, value, context)` 或 `tx.signal()` 投递带 schema 的 JSON 信号，返回 `delivered`/`duplicate`/`invalid`/`closed`/`not_found`；先于 sleep 到达的信号会留在任务内并在进入 sleep 时立即唤醒；`readSignal()` 返回 tagged `SignalState`（`{ kind: "value", value }` 或 `{ kind: "expired" }`）。
  - **可挂起工具（`ToolPark`）**：工具 `execute()` 可返回 tagged park `{ kind: "sleep", checkpoint?, until?, signals? }` 或 `{ kind: "wait", checkpoint?, on, policy }`（支持 `policy: "any"`）。挂起期间不占用 invocation，`Harness.wake()` 报告非活跃，跨重启保持挂起并在唤醒后携带 `api.wake` 与 `api.checkpoint` 重新进入 `execute()`；包装器（wrapper）返回非底层工具产出的 park 会被 `parkError()` 判定为 `invalid_park`；被中止时触发 `cancel()` 清理外部副作用。
  - **审批门控（Gates）与 Hook 派生任务**：`beforeTool` 钩子可返回 sleep 挂起工具调用，每次唤醒、注册表发布或重开都会重新执行完整 `call` 阶段，由当前注册的门控决定放行或拦截；`afterTools` 与 `onYield` 钩子可返回 `{ kind: "tasks", tasks }` 派生子任务以终止或续跑当前轮次；`SubmissionDraft.notify` 可在子会话结算提交中自动向父任务投递 `SubmissionSettled` 信号。

### 3. SQLite Schema v3 与 `FileSystem.flushDir` 目录持久性（v1.8）

- **测试文件**：`sqlite-migrations.test.ts`、`jsonl-storage.test.ts`、`env-node.test.ts`、`store-storage.test.ts`
- **验证不变量**：
  - **SQLite Schema v3 与纯文本索引**：`SqliteStorage`（最新 schema 版本 3）将任务 kind、submission requestId、文档 kind/key 等索引列从 JSON 字符串字面量迁移为纯文本，迁移与写入入口均拒绝包含孤立代理项（lone surrogate）或 NUL 字符的非法值；`StoreStorage` 同步迁移其 `tasks`/`submissions` 表并在打开时按需改写旧文档地址。
  - **目录项落盘（`FileSystem.flushDir`）**：`flushFile` 仅刷文件内容，断电可能保留主日志标记却丢失新建/重命名 sidecar 文件的目录项。`FileSystem` 新增必需方法 `flushDir(path, context)`（POSIX 以 `O_DIRECTORY` 只读打开并 fsync，Windows 写权限打开刷新，对非目录路径返回 `not_directory`，对 FIFO 立即拒绝不阻塞）；`jsonl-storage.test.ts` 通过记录操作序列断言 `fsync: true` 模式下每次新建或回收后首次追加 sidecar 都在写确认标记前调用 `flushDir`。

### 4. `pi.tool` v5 与 Pending Namespaces（v1.10）

- **测试文件**：`codemode.test.ts`、`codemode-describe.test.ts`
- **验证不变量**：
  - 扩展可通过 `ToolNamespace.pending` 与 `Extension.namespaces` 声明“工具尚未到达但正在连接”的命名空间（典型场景：连接中的 MCP Server）。
  - `codemode` 将无工具的 pending 命名空间展示为 connecting，并允许脚本在工具注册前经 `executeTool()` 的 `namespace` 选项调用 `<namespace>__<tool>`；调用在命名空间 pending 期间等待工具到达（最长 1 分钟），注册后即按真实工具名与钩子链执行，超时或命名空间就绪仍无该工具则返回 `tool_unavailable`。对应工具任务版本升至 **`pi.tool` v5**。

---

## 四、压缩、分叉与五后端通用一致性

### 1. 巨型压缩与分叉断言（`harness-compaction.test.ts`）

`packages/durable/test/harness-compaction.test.ts` 体积约 119 KB，是仓库中体量最大的单测文件之一。压缩以 `pi.compaction` entry 落盘（`ContextEdit[]` 是 `EntryRecord.edits` 的字段类型），核心验证：
- **因果锚点保留**：折叠历史轮次后，后续修改依赖的路径与关键上下文语义不丢失；
- **分叉隔离（`session-forks.test.ts`）**：分支 1 的压缩绝不污染同一父节点分叉出的分支 2；
- **每会话压缩配置覆盖**：验证会话级 `configure({ compaction })`（含 `enabled: false` 与 `modelOverrides`）相对 Harness 全局策略的优先级。

### 2. 五后端存储一致性（`storage-conformance.ts`，2,045 行）

`packages/durable/src/testing/storage-conformance.ts` 已扩展至 **2,045 行**，通过 `createStorageConformance()` 与 `registerStorageConformance()`（见 `packages/durable/src/testing/runner.ts`）对全部 **5 个存储后端**执行同一套参数化断言（含 `checkReceipts` 代理校验 `Storage.commit` 批提交回执契约与跨重开验证）：

| 存储后端 | 接入测试文件 | 典型定位 |
|---|---|---|
| `MemoryStorage` | `memory-storage.test.ts` | 纯内存参考实现与高速单测 |
| `JsonlStorage` | `jsonl-storage.test.ts` | 追加日志 + sidecar，含 `{ readOnly: true }` 与 `flushDir` 断电恢复 |
| `SqliteStorage` | `sqlite-storage.test.ts`、`sqlite-cloudflare.test.ts` | Node 与 Cloudflare Durable Object SQLite（驱动在 `@earendil-works/chord/sqlite`，schema v3） |
| `IndexedDbStorage` | `indexeddb-storage.test.ts` | 浏览器端持久化后端（`fake-indexeddb` 驱动） |
| **`StoreStorage`** | `store-storage.test.ts` + **`npm run test:store`（`vitest.store.config.ts`）** | 构建在 Chord Store 之上的第 5 后端，除跑满 2,045 行一致性套件外，还经 alias 替换复跑 25 份完整 Harness 套件 |

### 3. 执行环境一致性（`env-conformance.ts`，633 行）

`packages/durable/src/testing/env-conformance.ts`（633 行）通过 `registerEnvConformance()` 把参数化一致性模式复制到 `ExecutionEnv` 层，覆盖 argv exec、输出截断窗口（`window`/`skipped`）、`flushDir` 与双模式文件监听（native/polling，`watchCase` 超时放宽至 30 秒）。

外部包 `packages/env`（SSH 远程执行环境）的 `packages/env/test/conformance.test.ts` 直接调用 `registerEnvConformance()`，使 `RemoteExecutionEnv` 与本机 `NodeExecutionEnv` 跑同一套断言，并辅以随机操作序列的 differential 对比测试；CI 由 `.github/workflows/env.yml` 跨 5 种 OS 矩阵与 6 种 OS release daemon 持续验证“远端执行 == 本机直跑”。

---

## 五、对 Coding Agent 研发的架构启示

1. **把崩溃、挂起与重开写进日常单测**：
   进程中断、工具长时间等待外部审批、MCP 延迟连接都是 Agent 生产常态。通过代理挂死存储与时间推进把这些路径压缩到毫秒级单测，才能在重构时保住状态机不变量。
2. **用参数化一致性套件锁住多后端与多环境等价性**：
   当系统同时支持 5 种存储后端与本机/远端多种 OS 执行环境时，只有共享同一份 conformance 套件（加 `vitest.store.config.ts` 这类无改动复跑机制），才能避免新后端悄悄漂移出隐蔽差异。

# 04 · codemode：模型写代码编排工具调用

扇出型工具调用（批量读文件、聚合多源数据）若逐轮走 LLM 对话，中间结果会把上下文迅速撑爆。codemode 把循环与数据变换搬进 QuickJS-WASM 沙箱——**中间结果留在 VM 内，只有脚本输出与返回值进上下文**。

- **三种执行后端与双端平行实现**：`CodemodeSandbox`（worker 线程）、`InlineCodemodeSandbox` 与 `RemoteCodemodeSandbox`（含 `./portable` 与 Cloudflare Durable Object）；coding-agent 侧保存会话级 `store`，durable 侧用 `pi.codemode.journal` + 虚拟时钟支持确定性崩溃重放。
- **默认零内联 + 按需发现**：`inlineBudget` 默认为 `0`，模型通过 `await api(...args)` 与 BM25 排序检索工具签名；`pendingNamespaces` 与 `reachesTools: () => []` 让启动不再被慢速 MCP server 阻塞。
- **能力封闭但非 OS 沙箱**：`lockdown()` 与输出上限隔离的是 VM 能力面，调用的工具仍以宿主权限运行，且失败前已产生的外部副作用不会回滚。

codemode 是官方包 `@earendil-works/pi-codemode` 与两套宿主集成共同构成的编排原语：模型写 JavaScript，在 QuickJS-WASM 沙箱中调用宿主注入的工具与非 LLM 模型能力。它编排的是**工具调用与数据流**，不是专用子代理原语。

## 为什么是这个形状：设计考量

独立包 README 开篇概括基础能力边界：“Runs model-written JavaScript in a QuickJS VM (compiled to WebAssembly) where the only capability is calling injected tools. **Nested tool calls never enter the LLM context; only the script's output and return value do.**”（`packages/codemode/README.md`）。

这条合同回答的是扇出型工具工作（批量读文件、聚合多个来源、多步数据变换）的上下文经济学：逐轮委派时，每个中间工具结果都要付一次 LLM 上下文的钱；把循环搬进代码，中间结果留在 VM 里，**只有脚本吐出的 output 和返回值进上下文**。与 DSH workflow 的对照：`agent()` 钩子让脚本扇出子代理（隔离的是整个 agent 上下文）；codemode 让脚本扇出工具调用（隔离的是工具结果的上下文）——**同一思想（“脚本而不是对话持有循环、分支与中间结果”），作用在更轻的一级**。

## `packages/codemode` 的沙箱后端与 Cloudflare 导出

`packages/codemode` 提供 8 个子路径导出（`.`、`./declarations`、`./names`、`./discovery`、`./source`、`./portable`、`./cloudflare`、`./worker`），将沙箱抽象为一个共享基类与三种执行后端：

| 后端 | 实现文件 | 形态 |
|------|---------|------|
| `CodemodeSandboxBase` | `packages/codemode/src/runtime/execution.ts` | **共享基类**，统一桥协议校验（`BridgeError`）与确定性运行接口 `start()` |
| `CodemodeSandbox` | `packages/codemode/src/runtime/host.ts` | 本机 Node / Bun worker 线程宿主封装（包根 `.` 导出） |
| `InlineCodemodeSandbox` | `packages/codemode/src/runtime/inline.ts` | 不起 worker 线程，在调用线程运行 VM；受 `DEFAULT_INTERRUPT_BUDGET` 限制 |
| `RemoteCodemodeSandbox` | `packages/codemode/src/runtime/remote.ts` | VM 运行在**另一个 isolate**，工具调用经 RPC 回调至调用方；配套 `serveCodemodeRemote` |

**便携与 Cloudflare 入口**：

- **`@earendil-works/pi-codemode/portable`**（`packages/codemode/src/portable.ts`）：零 `node:*` 内建依赖，导出 `CodemodeSandboxBase`、`InlineCodemodeSandbox`、`RemoteCodemodeSandbox`、`serveCodemodeRemote` 以及名称匹配工具，可直接运行在 Cloudflare Workers、Durable Objects 与浏览器中。
- **`@earendil-works/pi-codemode/cloudflare`**（`packages/codemode/src/cloudflare.ts`）：面向 Wrangler（通过 `CompiledWasm` 静态导入 `quickjs-wasi/quickjs.wasm`），在重导出 `./portable` 之外提供 `createInlineCodemodeSandbox` 与 **`CodemodeSandboxDurableObject`**。后者是无状态 Durable Object（不落存储，默认 `DEFAULT_REMOTE_MEMORY_LIMIT_BYTES = 32 MiB`、`maxInterruptBudget = DEFAULT_INTERRUPT_BUDGET`，子类可覆写上限），部署为独立 Worker 并通过 `script_name` 绑定后，可将脚本 VM 与 agent 所在 Worker 线程彻底隔离。仓库附完整示例 `packages/codemode/examples/cloudflare`。

**确定性重放 API（`sandbox.start()`）**：沙箱启动面支持按记录重放——`onCall`、`run.deliver()`、`seed`、由 `startedAt` 起算的虚拟时钟、`onStarted`（VM 指纹）、`onIdle`、`run.finished`；契约要求 UTC、不得依赖 `WeakRef` / `FinalizationRegistry`。这是 durable 侧 `pi.codemode.journal` 确定性重放成立的前提。

## 两份平行实现的分工

codemode 在仓库中有 **coding-agent 侧**与 **durable 侧**两份并存实现，互不替代：

| 维度 | coding-agent 侧 | durable 侧 |
|------|----------------|------------|
| 包位置 | `packages/codemode` + `packages/coding-agent/src/extensions/codemode/` | `packages/durable/src/codemode/`（5 文件：`codemode.ts`、`describe.ts`、`index.ts`、`models.ts`、`output.ts`） |
| 入口 | `createCodemodeToolDefinition` / `createCodemodeTool`（`tool.ts`）+ 懒加载执行器 `execute.ts` | `createCodemodeExtension` / `createCodemodeTool`（`index.ts`） |
| 持久化语义 | 成功脚本的 `store()` 写会话 `codemode-store` custom entry，随分支路径重建 | 每次投递结果写任务文档 **`pi.codemode.journal`**（配合 `pi.codemode.run` 与对话文档 `pi.codemode.store`），按投递顺序记录 |
| 崩溃/重放 | 一次性执行，不重放；`store` 仅在成功时落盘 | **journal + 虚拟时钟确定性重放**：给定相同脚本、`startedAt`、`seed`、工具集与 store，在相同 VM fingerprint 下重放得到完全相同的调用序列，已发嵌套调用按 `c<VM call id>` 键重新挂载 |
| 模块版本 | — | **`CODEMODE_MODULE_VERSION = 3`**（`packages/durable/src/codemode/codemode.ts`）；版本或 fingerprint 变化时拒绝重放并以错误结束 |
| 语法约束 | `constrainedSampling`（`openai_lark` 使用 `CODEMODE_SOURCE_GRAMMAR`）让支持模型直接输出原始 JS 源码 | 同上 |

**为什么值得记**：这是“同一问题域、两种正当解法”的实例——coding-agent 需要的是**会话内可恢复的 store**；durable 是持久任务运行时，需要的是**可确定性重放的执行记录**。把一者描述成另一者的迁移是错的。

## 机制

### 发现协议：`api()`、`DiscoveryCatalog` 与 `inlineBudget = 0`

早期版本在 system prompt 中预内联工具声明，容易随 MCP 工具膨胀消耗上下文。现行设计将发现契约收敛进 `packages/codemode/src/discovery.ts`、`ranking.ts` 与 `names.ts`，并被 coding-agent 与 durable 两侧共同消费：

- **默认不内联声明（`inlineBudget = 0`）**：coding-agent 的 `SETTINGS_DEFAULTS.codemode.inlineBudget`（`packages/coding-agent/src/core/settings-defaults.ts`）与 durable 的 `DEFAULT_CODEMODE_INLINE_BUDGET`（`packages/durable/src/codemode/describe.ts`）默认均为 **`0`**。`codemode` prompt section 只列无命名空间工具名与各命名空间的一行摘要（总字符上限 `NAMESPACE_LINES_CHARS = 4096`），不内联大段工具声明；仅当 `codemode.mode === "only"` 时，被隐藏的活跃 `direct` 工具不受预算限制仍会内联，且 `offeredToolsLine()` 会用一句话告知模型“已声明工具在脚本里哪些不返回纯文本”。
- **统一目录与 `api(...args)`**：`DiscoveryCatalog`（`tools` + `namespaces`）驱动 `DISCOVERY_GLOBALS = ["api", "searchTools", "describeTool", "describeNamespace"]`（统一分发入口 `discover(catalog, global, args)`）。向模型主推 **`await api(...args)`**，返回紧凑单行 TypeScript 签名（参数注释以 `/* ... */` 展示）：
  - 传入命名空间名（任意拼写，如 `mcp__github` / `github` / `GitHub`）：低于 6,000 字符返回全量或摘要签名，超出则退化为工具名索引；
  - 传入工具名（`mcp__github__get_me`、`github.get_me` 或短名 `get_me`）：返回完整文档与类型签名；
  - 传入 `{ query, namespace?, limit? }`（或未命中的裸字符串）：执行排序检索，前两条给完整摘要签名，其余单行简表；
  - `searchTools()`、`describeTool()`、`describeNamespace()` 与 `ALL_TOOLS` 保留兼容。durable 侧通过 `discoveryCatalog(agent)`（`packages/durable/src/codemode/describe.ts`）构建目录，且 `api()` 返回值作为 global 记入 journal 保证重放一致。
- **BM25 排序与名称归一化**：
  - `packages/codemode/src/ranking.ts` 实现 Okapi BM25（`k1 = 1.2`、`b = 0.75`），支持 `Intl.Segmenter` Unicode 分词（纯 ASCII 走快路径，中文等非空格文本走分词器），按字段加权（工具名权重 `3`、命名空间文本 `0.5`，精确工具名最优先，其次按命中查询词覆盖数与本地完整名加分）；
  - `packages/codemode/src/names.ts` 提供 `toCodemodeIdentifier`、`comparableName`（大小写与标点不敏感匹配，如 `tools.Bash` 命中 `tools.bash`）、`findToolNamed`、`pendingNamespaceOf`。

### `pendingNamespaces` 与 `reachesTools: () => []`

异步连接中的外部工具来源（典型如启动时后台连接的 MCP server）不再阻塞 codemode 工具启动：

- **声明 pending namespace**：coding-agent 侧扩展通过 `pi.registerPendingNamespace(namespace, ready)` 注册（`codemode` 通过 `getPendingNamespaces` 读取）；durable 侧扩展在 `ToolNamespace` 上标记 `pending: true`，由 `packages/durable/src/harness/namespaces.ts` 的 `pendingNamespaces()` 收集。
- **脚本按需等待**：尚无工具落位的 pending namespace 在 `codemode` section 中标注为 `connecting`。脚本可以提前按任意拼写调用其工具（如 `tools.mcp__blender__render(...)` / `tools.MCP.Blender.Render(...)`）或经 `api("blender")` / `describeNamespace("blender")` 查询，宿主会等待该命名空间就绪（最长 1 分钟）；跨命名空间搜索则立即返回已有结果并附注未搜索的连接中命名空间。
- **`reachesTools: () => []`**：coding-agent 侧 `createCodemodeToolDefinition`（`packages/coding-agent/src/extensions/codemode/tool.ts`）显式声明 `reachesTools: () => []`——与 `tool_search` 的 `reachesTools: () => "all"` 形成对比：MCP 扩展在 `codemode` 启动前不必等待全部 server 连完，而是把等待粒度下沉到脚本实际触及的命名空间。

### `models.*`：非 LLM 决策模型与图像生成

两侧宿主均向脚本注入 `models` 命名空间（durable 侧可通过 `models: false` 关闭），使脚本在沙箱内直接驱动分类器与生图模型而不把中间数据灌进主对话上下文：

- **目录查询**：`models.getModelsOfType(type, provider?)`、`models.getAvailableOfType(type, provider?)`、`models.getModelOfType(type, provider, id)`（`type` 为 `"chat" | "image" | "classifier"`；返回给脚本前剥离可能携带凭据的 `headers`；chat 模型只列不可在脚本中调用）。
- **决策分类**：`models.classify(model, { state, images?, questions })` 支持 `choice` / `score` / `bool` 三类问题与可选多模态图片输入（可直接接 `tools.read()` 返回的图像块）。
- **图像生成**：`models.generateImages(model, { input, ... }, options?)` 生成图像块列表，脚本可用 `image(block)` 直接输出给模型并落盘。
- **安全与并发**：模型仅按 `{ provider, id }` 从宿主注册表解析，防止脚本构造恶意 `baseUrl` / `headers` 窃取凭据；单脚本同时在途的 `classify` / `generateImages` 上限为 **`MAX_CONCURRENT_MODEL_CALLS = 4`**（与 worker 上限无关）。
- **durable 侧实现差异**（`packages/durable/src/codemode/models.ts`）：目录函数作为宿主 global 记入 journal；而付费副作用 `models.classify()` / `models.generateImages()` 映射为内部隐藏工具（`pi.codemode.models.classify` 与 `pi.codemode.models.generateImages`，`callers: ["tools"]`），作为**嵌套 durable 工具调用**执行，从而天然获得独立 task、live 进度、abort、usage 记账与重放治理。

### 独立包的基础能力、资源与 lockdown

- **脚本封闭面**：`tools.<name>(args)`、`ALL_TOOLS`、`text(value)`、`image(...)`、`console.*`、`store(key, value)` / `load(key)`（单值上限 256 KiB、总量 1 MiB）、`exit()` 与宿主注入 globals；无原生 timers、`fetch`、`process`、`require`、`WebAssembly`。首行可选 `// @options: {"max_output_tokens": 10000, "timeout_ms": 60000}`。`CODEMODE_DESCRIPTION` 明示沙箱无 Node/浏览器 API，且当模型误把仅限脚本调用的工具当作直接工具调用时，`tool_unavailable` 诊断指引其通过 `await tools.X(args)` 在脚本中调用（`ToolDefinition.directCallError` / `AgentLoopConfig.missingToolError`）。
- **资源封顶与死锁检测**：`timeoutMs` 设硬期限（coding-agent 默认不设超时；图像生成可能耗时数分钟）；等待永不 settle 的 promise 立即失败；`memoryLimitBytes`（coding-agent 默认 256 MB）超限抛 `InternalError: out of memory`；输出超出 `MAX_OUTPUT_CHARS`（16 Mi 字符）或 `MAX_OUTPUT_ITEMS`（10 万条，`packages/codemode/src/runtime/prelude-source.ts`）以 `RangeError` 终止，防止宿主内存被死循环日志打爆。
- **lockdown 与桥校验**：`prelude-source.ts` 顶部的 `lockdown()` IIFE BFS 冻结 `globalThis` 与内建 intrinsics（通过 `OVERRIDABLE` accessor 化解原型 override mistake）；宿主侧 `packages/codemode/src/runtime/execution.ts` 用 `parseBridgeJson` / `parseStoreWrites` / `parseScriptError` 严检全部 worker payload，畸形消息以 `BridgeError` 优雅失败，不再假设 worker 消息可信。
- **worker 生命周期与准入**：`CodemodeSandbox` 的 `close()` 与 `stop()` 仅表示“已请求关停”而不等待 worker 真退出（防 Bun 上不可中断内建卡住进程）；宿主如需容量跟踪须接 `acquireWorker` 与 `onWorkerStarted(exited)`（`packages/codemode/src/runtime/host.ts`）。coding-agent 侧另设进程级准入（`packages/coding-agent/src/extensions/codemode/execute.ts`）：最多 **2** 个活 worker（`PI_CODEMODE_MAX_WORKERS` 可覆写），超出按到达顺序排队最多 **60 s**，**排队时间计入 `timeout_ms`**；durable 侧不内置全局池，由宿主传入共享 sandbox 自行治理。
- **图像与 guidelines**：coding-agent 侧 `saveImages`（`execute.ts`）在输出截断**之后**将每个 `image()` 落盘（权限 `0o600`、`wx` 经 `packages/coding-agent/src/utils/output-files.ts`）并前置 `[Image saved to <path> (...)]` 标签；`tools.read()` 读图直接返回 `structuredContent` 图像块；`toCodemodeDeclaration`（`tool.ts`）把工具的 `promptGuidelines` 拼入声明，确保未直接声明的工具仍把使用约束传递给脚本。

## 边界与上限

- **编排的是工具，不是 agent**：脚本里没有“起一个子代理”的内置原语，且脚本不能递归启动新的 `codemode`（`exposure: "model-only"` / `callers: ["model"]`）；要委派须把 subagent 做成注入工具。
- **无进程级隔离**：QuickJS 隔离与 `lockdown` 冻结的都是 **VM 能力面**，不是操作系统权限；脚本调用的工具以宿主权限执行，与 pi “无沙箱、边界在进程外”的一贯立场一致（[`harness/02-Boundaries/2.1`](../harness/02-Boundaries/2.1_no_sandbox.md)）。
- **副作用不回滚**：脚本失败时不提交 `store` 写入，但失败前已调用工具产生的文件/网络副作用真实发生，不会撤销。

## 与相邻原语的关系

- 比 [03](./03-subagent.md) 轻：同一“隔离执行”需求，委派整 agent 用 subagent，聚合工具调用与非 LLM 模型调用用 codemode；
- 是 [05](./05-ecosystem-tools.md) MCP 工具的高吞吐消费方，也是 `isMcpInputSchemaDeclarable` 不通过的 MCP 工具的回退入口；
- durable 侧通过 `pi.codemode.journal` 与嵌套 `pi.tool` 任务将脚本纳入可崩溃重放的持久边界（[07](./07-durable-tasks.md)）。

## 源码入口

| 路径 | 符号 / 一句话 |
|------|--------------|
| `packages/codemode/README.md` | 独立包合同：沙箱能力封闭、资源封顶、Cloudflare 用法、确定性重放 |
| `packages/codemode/src/discovery.ts` | `DiscoveryCatalog`、`DISCOVERY_GLOBALS`、`discover()`、`codemodeSection()`、`namedNamespaces()`、`offeredToolsLine()` |
| `packages/codemode/src/ranking.ts` | `rankDocuments()`（Okapi BM25 + `Intl.Segmenter` Unicode 分词）、`toolSearchText()` |
| `packages/codemode/src/names.ts` | `toCodemodeIdentifier()`、`comparableName()`、`findToolNamed()`、`pendingNamespaceOf()` |
| `packages/codemode/src/portable.ts` | 零 Node 依赖沙箱导出（`CodemodeSandboxBase`、`InlineCodemodeSandbox`、`RemoteCodemodeSandbox`） |
| `packages/codemode/src/cloudflare.ts` | `CodemodeSandboxDurableObject`、`createInlineCodemodeSandbox`、`DEFAULT_REMOTE_MEMORY_LIMIT_BYTES` |
| `packages/codemode/src/runtime/prelude-source.ts` | `MAX_OUTPUT_CHARS` / `MAX_OUTPUT_ITEMS`、`lockdown()` 内建冻结 |
| `packages/codemode/src/runtime/execution.ts` | `CodemodeSandboxBase`、`BridgeError` 与宿主侧桥消息校验 |
| `packages/codemode/src/runtime/host.ts` | Node/Bun worker 宿主、`acquireWorker` / `onWorkerStarted` 生命周期钩子 |
| `packages/coding-agent/src/extensions/codemode/tool.ts` | `createCodemodeToolDefinition`（`reachesTools: () => []`）、`createCodemodeSection`、`toCodemodeDeclaration` |
| `packages/coding-agent/src/extensions/codemode/execute.ts` | coding-agent worker 准入队列（上限 2 / 60 s）、`saveImages` 落盘 |
| `packages/coding-agent/src/core/settings-defaults.ts` | `SETTINGS_DEFAULTS.codemode`（`mode: "on"`、`inlineBudget: 0`） |
| `packages/durable/src/codemode/codemode.ts` | `CODEMODE_MODULE_VERSION = 3`、`CodemodeRunDoc`、`CodemodeJournalDoc`、`CodemodeStoreDoc` 确定性重放 |
| `packages/durable/src/codemode/describe.ts` | `DEFAULT_CODEMODE_INLINE_BUDGET = 0`、`discoveryCatalog()`、`codemodeSection()` |
| `packages/durable/src/codemode/models.ts` | `CATALOG_GLOBALS`、`MODEL_CALLS`、`createModelTools()`（内部嵌套工具 `pi.codemode.models.*`）、`MAX_CONCURRENT_MODEL_CALLS = 4` |

---

<!-- archive -->
## 版本史

- **v1.0.0–v1.0.3**：引入 `@earendil-works/pi-codemode` 与 coding-agent 内置扩展；补充输出上限（`MAX_OUTPUT_CHARS` / `MAX_OUTPUT_ITEMS`）、`lockdown()` 原型冻结与宿主 `BridgeError` 校验、`image()` 截断后落盘与 `tools.read()` 图像返回。
- **v1.2.0**：`packages/codemode` 扩展为三种沙箱后端（`CodemodeSandbox` / `InlineCodemodeSandbox` / `RemoteCodemodeSandbox`）与 `./portable`、`./cloudflare` 入口，并引入确定性重放 `sandbox.start()`；durable 侧独立新增 `packages/durable/src/codemode/`（与 coding-agent 平行并存）。
- **v1.3.0–v1.4.0**：worker 退出语义解耦（`acquireWorker` / `onWorkerStarted`）；coding-agent 侧新增全局 worker 准入池（默认上限 2 / 60 s / `PI_CODEMODE_MAX_WORKERS`）。
- **v1.6.0–v1.10.0**：引入统一发现协议 `api()` / `DiscoveryCatalog` 与 BM25 排序（`discovery.ts` / `ranking.ts` / `names.ts`）；`inlineBudget` 默认降至 `0`；加入 `pendingNamespaces` 与 `reachesTools: () => []`；完善 `models.classify()` / `models.generateImages()`（durable 侧映射为嵌套内部工具）；durable 模块版本升至 `CODEMODE_MODULE_VERSION = 3`。
- **v1.11.0**：durable 侧新增 **codemode parking**（`#12026`：仅等待 parked 嵌套调用时释放 VM，配合 `pi.codemode.deadline` 在唤醒后回放 journal 续跑）；`CODEMODE_DESCRIPTION` 明确无 Node/浏览器 API；模型直调仅脚本工具时报指引错（`ToolDefinition.directCallError`）。
<!-- /archive -->

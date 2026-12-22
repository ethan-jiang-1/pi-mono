# chord：应用组合运行时（v2，唯一运行时）

当应用里的对象同时活在 server、session workers、浏览器 tab 与沙箱终端中，难题不再是“怎么调 RPC”，而是**如何在插件热替换时保住活对象不掉线、如何在首屏并发 hold 时不被流控窗口卡成多轮往返、以及如何防止插件打包出第二份 React 实例**。`@earendil-works/chord`（v2，唯一现役运行时，386 src / 342 tests / 27 exports）就是为此设计的组合底座。

![Chord v2：跨进程对象、授权与热重载插件运行时](figures/chord-v2-runtime.svg)

先记住四条核心边界：

- **v1 已彻底删除且无迁移路径**：根导出即 Chord v2，原 `./next` 子路径已不存在；旧应用只能 pin `@earendil-works/chord@1.5.0`。
- **store schema v4 与 link 协议 v5 分离**：store schema 为 **v4**（干净首版历史标记，v3 代码拒绝打开 v4 store），而 wire link 协议 `PROTOCOL_VERSION` 仍保持 **v5**（`hold.rebind` 与首个 `bound` 越窗）。
- **契约懒校验与 `watch()` 等待初值**：contract schema 改为首次读取时校验（snapshot 直接持原对象）；`watch()` 在无初值或首跑失败时改为持续等待初值直到 source 结束或 abort（**ERNDL-1797**）。
- **构建期锁死双份运行时与缺失导出**：`boundary.test.ts` 将包依赖锁死为 `pi-schema` + `pi-telemetry`；插件构建不仅拒绝导入 host package 的未声明子路径，还可通过 `HostExports` 在构建期静态校验 ES 模块宿主导出（**ERNDL-1887**）。

---

## 深水区：完整契约、存储缓存、插件与 27 子路径

> `@earendil-works/chord`（`packages/chord/`）是跨进程应用组合运行时，根导出即 **Chord v2**（唯一现役运行时；v1 已整体删除且无迁移路径，演进记录见文末「版本史」）。
>
> **依赖与消费边界（硬事实）**：`packages/chord/test/boundary.test.ts` 将包依赖锁死为仅 **`@earendil-works/pi-schema`** 与 **`@earendil-works/pi-telemetry`**（均与包同版本锁步 pin），禁止依赖其它 `@earendil-works/pi-*` 包或越界相对导入；optional peer dependencies 三个——`esbuild ^0.28.2`、`ws ^8.21.0`、`react ^19.3.0`，仅在对应子路径按需导入。Workspace 消费者精确 **4 个**：`packages/durable`、`packages/env`、`apps/p2`、`apps/roam`（均 pin 当前锁步版本）；**`packages/coding-agent` 不依赖 chord**。源码规模已达 **386 个 `.ts`、342 个测试文件、27 条子路径导出**。

## 它解决什么问题

应用由若干 **objects** 组成，object 分布在多个进程中（server、workers、浏览器 tab、沙箱终端），并在其插件被 **reload** 时持续运行。Chord 负责「对象如何定位与存活、状态如何同步与持久化、代码如何按 host 热替换、谁有权调用哪些能力」，不承担 UI、具体业务与 LLM 编排。

## 核心对象模型与契约（`packages/chord/docs/design.md`）

- **Contracts（§5）**：用 `local`、`remote`、`method`、`event`、`queries`、`ordered`、`cached` 声明对象类型——含名称、定位实例的 `params`、宿主 host kind、成员集合与版本号。契约是运行期 JSON Schema 值，构建器来自 `@earendil-works/pi-schema`。受限名称（host kinds、object types、tables、documents、jobs、registries、messages namespaces、store owners）仅允许 `[a-z0-9@/._-]`，禁用 `~` 以便应用将 `~` 用作分隔符。`schemaFingerprint(schema, name)` 导出规范化形状指纹，供应用为外部存储的结构做版本比对。**contract schema 在首次读取时校验**（fingerprint / bind / check 值时抛错；读取 `bytes()` 的声明策略仍声明期校验），snapshot 直接持原 schema 对象。另有 `followedNames(contract)` 列出契约当前的跟随成员、`uuidv7()` 从根导出供应用生成时间序 ID。
- **类型品牌（Brands）**：`Brand<B, N>` 与泛型重载 `str<T>()`、`int<T>()`、`num<T>()`（`StringSchema<T>`、`IntegerSchema<T>`、`NumberSchema<T>`）仅在类型层区分不同 ID，不改变底层 JSON Schema、规范化形式或指纹，支持子品牌叠加与外部品牌接入。表主键（`KeyOf`、`tx.get`/`update`/`delete`、缓存查键）与查询条件（`eq`/`ne`/`lt`/`lte`/`gt`/`gte`/`inArray`）仅从列类型推导（`NoInfer`），混用品牌或传入宽化类型直接触发编译错误；`replacePrefix<T>` 保留列的品牌类型。
- **Facets（§16）**：插件通过 `defineFacet` 声明在单个 host 上 serve 哪些对象类型、向哪些 registries 贡献条目。工厂只做声明，由 Chord 统一激活与治理生命周期。
- **References 与按需跟随（§7）**：所有调用方拿到的都是 reference 而非对象本体；`host.get` / `host.hold` resolve 后即 live 且已 hydrate，本地与跨 link 形态一致并维系对象存活。
  - `self.follow(over, attach)` 让成员跟随可变输入源（源失败报 `follow_failed`）。
  - **`listOf(Row)` 与 `whileFollowed(schema)`** 声明按需跟随的 state 成员：仅在存在跟随者（watch、`self.on`、声明了该成员的 hold、被跟随的 derive）时才运行底层读；无跟随者时同步读抛 `not_ready` 且不阻塞 hydrate。普通 state 成员禁止直接或间接读取列表与跟随成员（staging 阶段即拒）。
  - **`HoldOptions` 与 `followMembers`**：`host.hold(Type, params, context, { follow })` 与 `host.get` 允许持有者在置入前声明要跟随的成员列表（`FollowedName<C>` 数组或 `"all"`），provider 在普通路径下等待这些成员产出首个结果后再发送首个 `bound`，避免二次往返；`followMembers(ref, members | "all")` 为已持引用按需追加跟随租约（弱引用持有源）。
  - **离开后保留最后状态**：引用被拒（`failed { denied }`）或结束（released、object ended、revoked、`gone`、host closed）后，`ref.member.value`、`ref.granted`、最后授权的成员与 `at(key).value` 仍同步返回离开前的最后值（从未有值则抛结束错误，自身失败的成员抛其自身错误）；方法调用、`watch`、`on`、`followMembers` 仍拒绝。denial 不清除消费者副本也不清空 `granted`，下次重新 allow 时绑定新值与新授权；对已结束依赖的 derive 在其最后值上计算。
- **Documents / Derives / Natives / Routines / Jobs / Registries**：
  - **Documents（§9）**：以 `defineDocument`（`DocumentDefinition`）声明、工厂内用 `self.document(definition)` 读取，经事务写入并落入 Chord store（契约的 `state` 成员名、`ref.state` 与 job 的 `ctx.state` 沿用 `state` 命名）。
  - **Derives（§12）**（`constant`、`mapShared`）、**Natives（§13）**（`self.open`）、**Routines（§14）**（`self.routines`）、**Jobs（§15）**（`defineJob` / `self.job`，持久化、活得比发起调用更久）、**Registries（§17）**（`defineRegistry`）。
- **Principals、Admission 与 Ticks 授权（§4）**：
  - 每个调用携带 principal（link 盖章、应用定型），对象按 `FacetHost.principalKey(principal, context)` 分实例保存；语言与主题偏好（`LocaleChoice`、`ThemeChoice`、`preferenceFacet`）同样以 principal key 存储；`renderMessage(message, language)` 经 `TranslationIndex.own` 按命名空间声明渲染任意插件消息。
  - **Admission**：remote contract 可声明 `admission` schema；`host.serve`、`host.route` 与 `createWorkers` 的 `admit(params, principal, self)` 在解析或转发前做每 principal + address 裁决（被拒调用不拉起 worker）；`deny(reason, message?)` 将 `MessageData` 写入 `forbidden` 错误的 `details.message`。路由支持 `RouteHandle.suspend` / `recover` 及 `resolve` 结果的 `refused()` 回调，阻止挂起地址上的迟到链接接管流量。
  - **Ticks**：remote contract 通过 `ticks` 声明细粒度授权位，取代旧式成员级开关与标志位：`remote(name, { ..., ticks: { write: { label?, gives: ["add", "edit"] }, export: {} } })`。每个 tick 可授予成员或其它 tick（Chord 计算传递闭包并拒绝环），或不授成员作为独立能力标记；被任一 tick 授予的成员仅在授予该 tick 时对调用方存在。`allow({ granted })` 仅接收 tick 名称，`admitted.granted` 与 `ref.granted` 暴露已授 tick 及其授予成员。`evolve` 提供 `addTick`、`removeTick`、`renameTick`、`changeTick`、`splitTick`，配套 `CurrentTicks<C>`、`tickMapping(contract, fromVersion)` 与 `ticksOf(contract)` 支撑跨版本映射。
- **`watch()` 等待初值（ERNDL-1797）**：在无初值或首跑失败的 state member / derive 上调用 `watch()` 时，改为持续等待初值直到 source 结束（返回结束错误）或 context abort，不再因首次失败直接 reject，使 `useWatch`、`watchStore`、`TuiScope.watch` 能在恢复后正常渲染。要读取失败请读 `.value`；原生 watchable 与直接 keyed open（`ref.member.watch(key, ctx)`）仍立即 reject。
- **`host.usableRegistry(R)` 与 `reloadState(host)`**：`usableRegistry(R)` 同步返回当前可用 registry 值（无则返回 `undefined`），让 React/TUI 首帧无需多一次 commit；`reloadState(host)`（`chord.reloads`）暴露客户端重载状态供应用释放旧代码引用。
- **Link 协议 v5 与 `ctx.admittedOrigin`（`packages/chord/src/data/errors.ts`）**：
  - **`PROTOCOL_VERSION = 5`**（不同版本 host 在 `hello` 阶段即被拒绝；注意这与 store schema **v4** 是两个独立版本号）。
  - **Entry point 准入来源**：`host.accept` 支持 `admittedOrigin`（`AcceptOptions`），服务端可通过 `ctx.admittedOrigin` 直接读取页面 origin（不进入 principal key，也不跨 worker 转发）。
  - **首个 `bound` 越窗与 `hold.rebind`**：一个 hold 的首次 `bound` 绕过流控窗口，在对象就绪的 turn 末尾合并同一 origin 的首批绑定一次发出（位于等待中的 `state` 之后），消除页面打开多波 hold 时的逐波 `ack` 往返；其余消息（提交 `state`、reload/失败/重准入引起的重绑、后续跟随成员行）仍受流控窗口（未确认数 < 2）约束。relay 对已经向下游转发过首个 `bound`（即使为空）的 hold 发起上游重持时标记 `hold.rebind: true`，provider 按重绑受窗下发；relay 将过滤为空的 `bound` / `state` 以空帧转发，保持上游 FIFO 信用一致。
  - **错误模型**：`ChordError` 由 `CHORD_ERROR_REASONS` 强制校验 `code` 与 `reason` 配对（`invalid` 必填 `args | params | member | host_address | reentrant | read_after_bulk | cycle`，其余 code 为 `contract_mismatch`、`forbidden`、`gone`、`not_ready`、`released`、`too_large`、`unavailable`、`aborted`）；插件自定义业务错误通过 `PluginError` 跨 link 传递 `code` / `message` / `details`（堆栈与 `cause` 均不跨 link）。
- **Reload / Rollout（§21）**：按 host 逐个 rollout，重启受影响插件的活对象；旧工作在旧 attempt 上排空（`reloadDrainTimeout` 默认 5 s，超时切 `released` 并报 `drain_timeout`），新调用排队等待新代码；`RolloutHost` 为 tagged union（`{ kind: "reloaded" | "stopped" | "failed", ... }`）；被移除方法的兼容替换器 `call(args, ctx, current)` 可读取当前版本成员。

## Store、查询、Cached Tables 与 Ordered Members

| 机制 | 核心接口与行为 |
|---|---|
| Store 与查询 | `openStore`、`defineTable`（索引支持非 `opt` `bool()` 列）、column sets（`defineColumns`/`exists`/`join`）；live queries（`self.query` + commit index 按等值桶跳过无关读）；named queries（`queries` 成员 + `self.queries`/`self.liveQuery`/`self.count`/`page`，支持 `local` facade 转暴露子集）；`self.list`（固定书签分页与无选项 `WholeList<T>` 整表读取）；`rows()` 列表分页与 CTE 区间边界 seek |
| **Cached Tables** | `self.cache(table, { columns?, indexes?, ordered?, where?, map?, schema?, intern? })` 在 owner 进程内维护表行，每次 adopted commit 后由提交步自动同步（批量写先选键再单语句回读）。索引仅支持声明式 `byEq` / `byPrefix` 及有序索引（须镜像表索引；单行索引项存为紧凑 `OneRow`）。`map` 可转为紧凑记录（实现 `cached` 成员须配 `schema` 并通过 `FitsExactly` 校验）；`intern` 驻留指定 `str()` 列；`where` 仅保留活跃行（归档行离开内存）。`tx.check((read) => ...)` 在提交步写入前同步读缓存（叠加同组前置步骤 overlay，抛错拒提交且对象保持 live）；`cached(cachedFacts(...))` 跨同 host 对象暴露只读视图；`cache.subscribe`（按表）与 `self.subscribeCommit`（按对象整次提交聚合，通过 `commit.changes(cache)` 读取，无监听者零分配）；`cache.rows()` 零拷贝全量遍历 |
| **Ordered Members** | `ordered(Row, { key, order?, direction? })` 在 `local` 契约声明内存全序行集；`self.ordered` 支持三种形态——固定源 `self.ordered(attach)`、按需投影 `self.ordered(attach, { project })`（仅投影窗口可见行、尾后首行及探针）、可变输入源 `self.ordered(over, attach, { project? })`（随 writable 输入重建并重置各列表窗口为首页）；配合 `sortedSplices(before, after, ordered)` 计算有序差分 |
| **Sync（experimental）** | `./sync`：store outbox 经 `uploadSession` / `pullSession` / `foldSession` / `FlushScheduler` 同步到 remote slots；`SyncFileSystem` 要求实现 `flushDir(path, context)`；`FileSystemSyncRemote` 不自动创建缺失 root（直接报 `not_found`） |

## 插件布局、构建、Surfaces 与宿主栈

- **Folder Plugin Layout（`./plugins`、`./plugins/runtime`）**：
  - 插件是仓库中的目录，由仓库根 `package.json` 的 `chord.plugins` 列出（或单插件仓库把 facet 文件置于顶层 / `src/`），不再有 per-plugin `package.json`。插件以它在 plugin root 下的相对路径命名（如 `notes`、`acme-suite/polls`、`@acme/polls`），不以包名命名；依赖取 facet 之上最近的 `package.json` 并按 install top 统一安装。
  - `installPlugin(source, root, kinds, context, options?)` 要求显式传入 `kinds`；install 标记在每次发现时比对已装字节与 install top。构建会复制 plugin root 内相对路径导入的任意文件，记录 `tops`（依赖来源 install tops）、`links`（经过的符号链接）及无专用 loader 的输入文件（如 `.txt`），令文件编辑、依赖重装或符号链接变更均能触发精确重建。
  - **严格 host-package 子路径约束与 `AppApi.files`**：构建拒绝插件或其依赖导入已声明 host package 的其它子路径（如 `react-dom` 为 host package 时拒绝 `react-dom/client`，`@base-ui/react/accordion` 旁拒绝 `@base-ui/react/menu`），避免打包出带独立 React context 与模块状态的第二份副本。`AppApi.files` 允许应用 API 发布文件：导入 API 版本下非模块子路径（如 `@acme/app/v3/notes`）时经 API 包 `exports` 解析并作为副本内联，纳入 `copied` 与 `inputs` 依赖追踪（遵守单版本与 host-kind 规则）。
- **插件选择、堆叠、编译与构建缓存**：
  - **`select` / `applyOnly` / stack `shadowed`（ERNDL-1839）**：`createPlugins` 新增 `select(found, ctx)` 按插件返回 `{ kind: "load", required }` 或 `{ kind: "exclude", reason }`；`applyOnly(which, steps, ctx)` 仅应用指定插件；root `{ path, stack }` 中先声明者覆盖后声明者，被覆盖者列为 `discovery.shadowed`。
  - **基于磁盘比对的 dirty 标记（ERNDL-1781）**：dirty 标记改为将磁盘字节/链接目标与运行中构建比对，不再仅凭文件事件锁存（修复 Windows 读操作触发全量标脏、edit+revert 误标脏等问题）；文件监听抽为独立导出 `@earendil-works/chord/files`（`FileWatcher`、`ContentReads`）。
  - **`CodeCache` / `HostExports` / `FacetCache` / `fetchPlugin`**：`CodeCache`（V8 `vm.Script` 编译缓存）；`HostExports`（构建期静态校验 ES 模块宿主导出，**ERNDL-1887**）；`FacetCache`（测试 harness 跨进程复用不变检出的构建产物）；`fetchPlugin` / `FetchRefused`（独立拉取并按 `maxUnpackedBytes` 拒绝超限 npm 解压包，**ERNDL-1737**）。
  - **`BuildMemo` 支持 worker base**：除 page base 外也可缓存 worker base 构建。
  - `Plugins.apply(steps, context)` 串行化应用变更并返回 `AppliedChanges`（含 `restartNeeded`）；`Plugins.changedBase(context)` 与 `PluginsState.base` 给出变更的 base 文件有序列表。
- **Web / TUI Surfaces 与 ESM Base Bundle（`./surfaces`、`./web`、`./react`、`./tui`、`./tui/launcher`）**：
  - 页面 base bundle 采用 **ES module**：`pageScripts` 输出 `<script type="module">`（排在延迟执行的插件脚本之后），`PageAssets.preload` 输出共享 chunk 的 `<link rel="modulepreload">`；页面 base 及其依赖中的全动态 `import(x)` 与无法解析的字面 `import()` 均视为构建错误。
  - **Lazy page modules**：页面 base 中的字面 `import("...")` 拆分为内容哈希的独立 chunk，挂载于 `/_chord/web/lazy/` 永久缓存按需加载，与主脚本共享单一模块图（单一 React 实例）；插件自身不允许 `import()`，终端 base 将其内联。
  - `WebScripts` 与 `TuiScripts`（v2）的状态为 `{ kind: "building" } | { kind: "built", set }`；`webSurface` / `tuiSurface` 接收 `context` 与 `close()`；`BuildMemo` 为测试 harness 在单进程内缓存页面 base 构建并在退出前以 `changedInputs()` 校验输入未被修改。
  - `startPage` 负责浏览器连接循环与插件就地换装；`startTerminal` 在 Node permission model 沙箱子进程运行终端代码（无 fs/网络/SQLite，`requireSandboxNode`）。
- **HTTP、Workers、App Kit 与 Telemetry**：
  - **HTTP（`./http`）**：Web 标准 `fetch` handler、默认拒绝（无 principal 且非 `public: true` 返回 401）、CSP nonce、签名 cookie、links 心跳。
  - **Workers（`./workers`、`./workers/child`）**：按 host kind 地址按需 fork / 空闲停止，esbuild 将 base 打包至私有临时目录再启动。`PluginRuntime.runs(host)`、`Runs` 与 `StartSet.scripts` 按 `{ digest, dir }`（`LoadedScript`）记录运行脚本，同一 digest 从另一目录加载时在 Node host 上重评以更新 `pluginFile` 目录绑定。`processLock`（macOS/BSD 使用内核托管的目录 flock，AIX/SunOS 抛错）与 `processLockState(name, ctx)` 提供进程锁查询。
  - **App Kit（`./app`、`./app/files`）**：`startServer` / `startWorker`、数据目录权限（0700/0600）、sessions、owner link/token、设备配对、`Files`、`exportData`/`importData` 及可选认证 facet（`defineUsers`、`inviteFacet`、`ephemeralLoginFacet`）。
  - **Telemetry（`./telemetry-sqlite`、`./telemetry-sqlite/node`、`./telemetry-ingest`）**：`CHORD_TELEMETRY_SCHEMA`、`chord.call`/`chord.method`/`chord.commit` 等 span 面；页面与 worker 在内存缓冲并批量上送 server `ingest`（上限 1,200 spans/分钟、盖 `chord.host: browser`），落地便携 SQLite `TelemetryStore`。

## 入口点（全部 27 条内容 subpath exports + `./package.json`）

全部核验自 `packages/chord/package.json`：

| 分层 | Subpath Exports | 职责摘要 | 运行位置 |
|---|---|---|---|
| 核心共享与原语（6） | `.`、`./context`、`./delta`、`./json`、`./watch`、`./output` | 契约/对象/hosts/facets/documents/derives/jobs/links/registries/store/surfaces 共享面（含 `uuidv7`、`followedNames`、`reloadState`）；显式取消与 telemetry `Context`；JSON 事务 delta；JSON 工具；`Watch`/`NativeWatch`；有界输出缓冲与自适应 `Progress` | Node 与浏览器 |
| SQLite 与 Telemetry 存储（6） | `./sqlite`、`./sqlite/node`、`./sqlite/cloudflare`、`./telemetry-sqlite`、`./telemetry-sqlite/node`、`./telemetry-ingest` | 便携 `SqliteDatabase` / 迁移 runner / `BOUND_LIMIT`；Node 与 Cloudflare DO SQLite 适配器；SQLite `TelemetryStore` 与批量遥测接收 | 通用 / Node / Cloudflare DO |
| Node 宿主、插件、文件与压缩（10） | `./http`、`./files`、`./compression`、`./workers`、`./workers/child`、`./plugins`、`./plugins/runtime`、`./app`、`./app/files`、`./surfaces` | HTTP `fetch` 与 links 端点；**`./files`（`FileWatcher`、`ContentReads`）**；同步 deflate 压缩；worker 编排与无 esbuild 子进程入口；插件构建/watcher/rollout（`CodeCache`/`HostExports`/`FacetCache`/`fetchPlugin`）与无 esbuild 运行时；App Kit 与文件服务；web/TUI 服务端构建与 `BuildMemo` | Node |
| 客户端与沙箱终端（4） | `./web`、`./react`、`./tui`、`./tui/launcher` | 浏览器入口 `startPage` 与主题/语言跟随；React hooks（`HostProvider`/`useHold`/`useLive`/`useWatch` 等）；沙箱终端运行时；可信侧终端启动器 | 浏览器 / 沙箱 Node / Node |
| 实验性同步（1） | `./sync` | Store outbox → remote slots 同步会话与 `FlushScheduler`（**experimental**） | Node 与浏览器 |

另有元数据指针 `./package.json`。

## 三份权威文档并读与锚点

| 文件 | 规模 | 回答什么 |
|---|---|---|
| `packages/chord/docs/design.md` | 5,241 行（31 章） | **是什么**：§3 hosts/links、§5 contracts、§6 objects、§9 documents、§10 store、§21 reload、§22 wire、§25 app kit、§29 telemetry、§30 cost model |
| `packages/chord/docs/decisions.md` | 5,115 行（42 个专题节） | **为什么不选其它方案**：被否掉的方案与决策依据 |
| `packages/chord/docs/slices.md` | 831 行 | **怎么分步构建** + Carry-over 清单（`AGENTS.md` 规定 carry-over 必须随同一变更落地） |

- `packages/chord/README.md`：对象模型摘要、全部入口点表与 `Context`/`telemetry-sqlite`/`delta`/`watch` 约定
- `packages/chord/docs/`：共 49 篇 `.md`（含 `docs/plugin-authoring.md`、各 slice 规格）+ 17 个专题目录（`admission/`、`dependencies/`、`durable-observers/`、`events/`、`flow-control/`、`guide-plugins-hosts/`、`host-keyed/`、`http-workers/`、`i18n/`、`p3-features/`、`plugin-model/`、`plugin-primer/`、`shared-holds/`、`slice-7b/`、`store/`、`theming/`、`tutorial/`）
- `packages/chord/src/`：共 **386** 个 `.ts`（测试文件 **342** 个）；27 个内容 subpath exports（含新增 `./files`）
- `packages/chord/test/examples/`：递归 262+ 个 `.ts`；`packages/chord/test/boundary.test.ts` 锁定依赖边界
- `packages/chord/CHANGELOG.md`：逐版本记录至 `1.11.0`；`/sync` 仍标注 experimental
- 关联文档：[`schema.md`](./schema.md)（`@earendil-works/pi-schema`）、[`durable-and-storage.md`](./durable-and-storage.md)（`StoreStorage` 与共享 SQLite 驱动）、[`apps-roam.md`](./apps-roam.md)、[`apps-p2-legacy.md`](./apps-p2-legacy.md)

## 版本史

<!-- archive -->

### 与已删除 v1 的断裂对照

v1（cell/cluster/connection API）在 v1.5.1 先整体移到 `@earendil-works/chord/old`，随后连 `src/old`、`test/old`、`docs/old` 一并删除，无迁移路径（仍跑 v1 的应用只能 pin `@earendil-works/chord@1.5.0`）。

| 旧（v1，已删除） | 现（v2，唯一运行时） |
|---|---|
| `@earendil-works/chord` 根 export = v1；`./next` = v2 | 根 export = v2；`./next` 导出不存在 |
| placement `hostNamed`/`hostFamily`、`GetOptions.at` | host 归属直接在 contract 声明（design §3/§5） |
| v1 `PROTOCOL_VERSION = 4`、帧形状、window/pendingCap | v2 wire 见 design §22；协议演进：1.5.1=1 → 1.7.0=2（grantable）→ 1.8.0=3（follows）→ 4（ticks）→ 1.9.0=**5**（`hold.rebind`） |
| cell / `linger` / `retire` / async `get` | documents / state / references（§6–§9、§11） |
| `src/next`（146 `.ts`）+ `src/next-node`（29） | `src/` 21 模块 + 根部 7 `.ts`，共 370 `.ts`（约 87.3k LOC） |

### 关键版本演进（v1.5.1 → v1.10.0）

- **v1.5.1**（[_change_log/0012](../_change_log/0012-v1.5.0-to-v1.5.1.md)）：Chord v2 转正、v1 整体删除；落地 slices 9–13（telemetry、HTTP、workers、plugins、app kit、surfaces）；reload 改为重启变更插件的活对象。
- **v1.6.0–v1.6.1**（[_change_log/0014](../_change_log/0014-v1.5.2-to-v1.6.0.md)、[0015](../_change_log/0015-v1.6.0-to-v1.6.1.md)）：slice 14（named queries、lists、column sets、admission）；全 API tagged-union 扫荡；`/sync` 移除 writer epochs；optional peer 改为 ranges。
- **v1.7.0**（[_change_log/0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)）：slice 15（`grantable`/`flags`，协议 v2）、`deny(reason, message?)`、commit index、`self.follow(over, attach)`、`Plugins.apply` 串行化。
- **v1.8.0**（[_change_log/0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)）：13 条 Breaking——`defineDocument` 取代 `defineState`、`listOf`/`whileFollowed`（协议 v3）、ticks 取代 `grantable`/`flags`（协议 v4）、cached tables（`self.cache`、`tx.check`、`subscribeCommit`、`where`、`rows()`）、ordered in-memory members（`self.ordered` 三形态）、`WholeList<T>`、named queries facade、`PluginsState.base`/`changedBase`、`/sync` 强制 `flushDir` 且不自建 root。
- **v1.9.0**（[_change_log/0018](../_change_log/0018-v1.8.0-to-v1.9.0.md)）：插件改为仓库目录（`chord.plugins`、按路径命名、无 per-plugin `package.json`、`installPlugin` 必填 `kinds`）；受限名禁用 `~`；link 协议升至 **v5**（`hold.rebind`、首个 `bound` 越窗）；引用离开保留最后状态；类型品牌（`Brand<B, N>`）；worker `runs` 改为 `{ digest, dir }`；删除 `clearStaleLock`、`processLock` 在 AIX/SunOS 抛错；新增 `BuildMemo`、`hold({ follow })`、`processLockState`；同轮 `apps/p3` 删除，消费者收敛为 4 个。
- **v1.9.1**（[_change_log/0019](../_change_log/0019-v1.9.0-to-v1.9.1.md)）：页面 base bundle 改为 ES module（`<script type="module">`、`PageAssets.preload`），动态 `import(x)` 与未解析字面 `import()` 报错；新增 `/_chord/web/lazy/` 懒加载页面 chunk。
- **v1.10.0**（[_change_log/0020](../_change_log/0020-v1.9.1-to-v1.10.0.md)）：构建拒绝 host package 的其它子路径；新增 `AppApi.files` 发布文件内联与依赖追踪。
- **v1.11.0**（[_change_log/0021](../_change_log/0021-v1.10.0-to-v1.11.0.md)）：3 条 Breaking——store schema 升至 **v4**（link 协议仍 **v5**）、contract schema 懒校验（首次读取校验，snapshot 直持原对象）、`watch()` 首跑失败改为等待初值（**ERNDL-1797**）；新增 `CodeCache`、`HostExports`（**ERNDL-1887**）、`FacetCache`、`fetchPlugin`/`FetchRefused`（**ERNDL-1737**）、`select`/`applyOnly`/stack `shadowed`（**ERNDL-1839**）、`@earendil-works/chord/files`、`ctx.admittedOrigin`、`uuidv7()`、`followedNames()`、`host.usableRegistry()`、`reloadState()`、磁盘比对 dirty 标记（**ERNDL-1781**）。导出增至 **27** 个，源码 **386** 文件，测试 **342** 文件。

<!-- /archive -->

# apps/p4：旗舰产品线（p4 + p4-mac + p4-windows）

## 为什么值得先花 30 秒看清这张图

如果你是冲着 `coding-agent` CLI 进的这个仓库，很容易误判全仓重心。实际上，仓内规模最大、演进最快的现役产品线是 **`apps/p4` 家族**——它在尝试解一个更棘手的工程题：**一个人一台本机常驻 server，怎么同时跑几十个可热重载插件、让每个活跃 session 进程隔离又控住内存（≤ 55 MiB USS）、还让浏览器与双原生桌面壳共用一套权限与 UI 契约？**

答案是极简 **Base**（改了必须重启）+ **31 个 Chord 插件**（`p4 apply` 热重载）+ **Things 统一权限世界**。先看下面这张拓扑图，再决定你要往哪一层深潜。

![apps/p4 进程拓扑与 Base / Plugin 热更新边界](figures/p4-process-topology.svg)

## 先记住四条反直觉的边界

- **仓内主力不在 `packages/coding-agent`，而在 `apps/p4`**：`apps/p4` + `p4-mac` + `p4-windows` 非测试核心源码约 166.8k 行（含 `p4-mac/scripts/` 约 168.8k），且位于根 `npm run check` 与 `test.sh` 之外，有自己独立的门禁（`cd apps/p4 && npm run check` / `npm test`）。
- **本机控制通道不走 HTTP、不传 token**：`p4 CLI` 直接走 `0700` 私有目录下的 POSIX Unix socket（OS 用户即信任边界）；正因为 Windows Named Pipe 默认同机多用户可达（**ERNDL-1059**），`apps/p4-windows` 走远程 Pi 优先路线。
- **插件之间互不直接 `import` 内部代码**：`server.ts` / `worker.ts` / `web.tsx` 只允许导入 `@earendil-works/p4/v1*` 版本化入口；宿主单例（改需 restart）和按拷贝打入的插件契约（改即 live reload）在构建期就被测试钉死。
- **多插件应用的 ACL 与缓存只实现一次**：插件把领域对象申报为 Kind，统一挂载到 `pi.things`——不自己写权限检查，也不各自维护列表缓存。

> 下面是完整的技术深水区（运行时硬要求、目录安全不变量、Base 分工、Things 管线、31 插件全表、原生壳对比与 12 条测试铁律）。历史原型 p2 与已删 p3 见 [`./apps-p2-legacy.md`](./apps-p2-legacy.md)。

---

## 深水区：完整架构与工程契约

`apps/p4` 家族（`apps/p4` + `apps/p4-mac` + `apps/p4-windows`）是仓库内规模最大的应用产品线，非测试核心源码合计约 166.8k 行（含 `apps/p4-mac/scripts/` 约 168.8k 行；其中 `apps/p4` 含 2,287 个跟踪文件、2,174 个 `.ts/.tsx` 文件、`src/` + `plugins/` 非测试 TS/TSX 约 153.9k 行；`apps/p4-mac` 167 个文件，`App/` + `PiKit/Package.swift` + `PiKit/Sources/` 非测试 Swift 6,075 行，计入 `scripts/*.{swift,ts}` 为 8,055 行，明确不含 `PiKit/Tests/` 10,615 行测试；`apps/p4-windows` 161 个文件，`Pi.Core/` + `Pi/` 非测试 C# 约 6.9k 行）。它也是 `packages/chord`（v2）、`packages/durable`、`packages/env` 与 `packages/mcp` 共同汇聚的目标应用实现（[target-api](../../apps/p4/docs/target-api.md)）。

> `apps/*` 虽在根 `package.json` 的 `workspaces` 中，但属于 `private` 应用，不计入 12 个 `packages/*` 包（11 个公开发布）；同时 `apps/p4` 位于根 `npm run check` 与根 `test.sh` 之外，拥有独立检查与测试入口（`cd apps/p4 && npm run check` / `npm test`）。历史上的 p3 与现役原型 p2 见 [`./apps-p2-legacy.md`](./apps-p2-legacy.md)。

## 1. 架构定位、运行前提与本地信任边界

`apps/p4/README.md` 将 p4 定性为 **"One Pi per person"**：每个人在自己机器上运行一个长期驻留的 server，每个活跃 session 按需拉起一个独立的 worker 进程，业务域几乎全部下沉为可热重载的 Chord 插件；客户端既可以是浏览器页面，也可以是原生桌面壳（`apps/p4-mac`、`apps/p4-windows`）或通过 Radius 接入的远程帧壳。

### 运行时与浏览器硬要求

| 维度 | 硬要求 | 关键说明 |
|---|---|---|
| Node 运行时 | `>=26.3.1`（`apps/p4/package.json` `engines`） | 源码直接以 `--conditions=source` + Node 原生类型擦除执行；发布版通过 `apps/p4/scripts/build-release.ts` 打包 |
| 浏览器能力 | 必须支持 **Navigation API** | Chrome 102+、Safari 26.2+、Firefox 147+；缺失时页面直接提示不支持。历史栈与抽屉/弹窗回退完全建立在单一 history owner 上 |
| 默认端口与多 Pi | 默认 Pi 名 `default`，端口 `8799` | 其余命名 Pi（`--pi <name>`）首次启动分配空闲端口并写入 `pi.json`；`--port <n>` 单次覆盖 |
| 平台目录布局 | 对齐 `packages/env/docs/paths.md`（`PiDirs`） | 按用途拆为 `config` / `data` / `state` / `cache` 四类目录；`--dir <path>` 合并到单目录 |
| 本机命令通道 | POSIX Unix Domain Socket（`server.sock`、`supervisor.sock`） | **仅限 POSIX（Linux、macOS、Android）**；Windows 本地 server 暂不支持，等待 **ERNDL-1059** 解决命名管道同机多用户可达问题 |

### 四类平台目录与安全边界

`apps/p4/src/files.ts` 通过 `piDirsOn` 将每个 Pi 的文件按操作系统惯例拆分，并由 `p4 paths [--pi <name>] [--json]` 输出：

| 类别 | 内容 | macOS（不读 `XDG_*`，保证 Finder 启动的 Mac App 与 CLI 路径一致） | Linux / 其余 POSIX（绝对路径 `XDG_*` 可覆盖） | 对本机 Agent 的可见性 |
|---|---|---|---|---|
| `config` | `pi.json`、用户自写 `plugins/` | `~/.config/pi/pis/<name>` | `$XDG_CONFIG_HOME/pi/pis/<name>`（默认 `~/.config/...`） | 可见（允许 Agent 协作开发插件） |
| `data` | SQLite store、sign-ins、sockets | `~/Library/Application Support/Pi/Pis/<name>` | `$XDG_DATA_HOME/pi/pis/<name>`（默认 `~/.local/share/...`） | 隐藏（`MachineHost.hidden`） |
| `state` | `logs/server.log` | `~/Library/Logs/Pi/Pis/<name>` | `$XDG_STATE_HOME/pi/pis/<name>`（默认 `~/.local/state/...`） | 隐藏（`MachineHost.hidden`） |
| `cache` | Node compile cache | `~/Library/Caches/Pi/Pis/<name>` | `$XDG_CACHE_HOME/pi/pis/<name>`（默认 `~/.cache/...`） | 运行期缓存 |

安全不变量（`apps/p4/src/files.ts`、`apps/p4/src/local-socket.ts`）：

1. **OS 用户即本机信任边界**：`p4` CLI 通过私有 `0700` 数据目录下的 `server.sock` 与 server 以单次 JSON 请求/响应通信，不走 HTTP、不传 token。同 OS 用户的进程（含本机工具与插件）可执行 `stop`/`apply`，其他 OS 用户被文件系统权限拦截。
2. **目录与插件根防护**：每次启动将 Pi 目录收紧为 `0700`（文件 `0600`），拒绝 home 目录、根目录、他人所有目录、或父目录全局可写且无 sticky bit；对可由他用户（`o+w`）写入的 `config` 或插件根直接拒绝启动，避免加载被篡改的插件代码。
3. **Socket 路径长度与竞争保护**：通过 Chord 的 `processLock` 原子接管 `server.sock` / `supervisor.sock` 防止崩溃后双起。若 socket 路径超过平台上限（macOS 103 字节、Linux/Android 108 字节），`socketAddress` / `shortLink` 自动在 `DARWIN_USER_TEMP_DIR` 或 `$XDG_RUNTIME_DIR` 下创建无状态短符号链接绑定；锁本体仍留在原数据目录。
4. **Windows 阻塞点（ERNDL-1059）**：Windows 上对应机制为 Named Pipe，默认同机所有本地用户均可连接，因此在完成命名管道访问控制与接管防护前，`apps/p4` 本地 server 仅运行于 POSIX，而 `apps/p4-windows` 采取远程 Pi 优先路线。

### 进程拓扑与 CLI

```text
p4 CLI (bin.ts) ── Unix socket (server.sock / supervisor.sock) ──► supervisor.ts
                                                                       │ (crash backoff 1s..30s / RESTART_EXIT=75)
browsers / p4-mac / p4-windows ── WebSocket /chord (token, no cookie) ─► server.ts [Host: Server()]
                                                                           │ 1 IPC link per active session
                                                                           ▼
                                                                    worker.ts [Host: Session({ session })]
                                                                           │ on-demand Worker thread
                                                                           ▼
                                                                    QuickJS-WASI codemode VM (64 MiB cap)
```

`apps/p4/src/bin.ts` 提供命令：`p4`（等同 `start`，后台拉起并打印端口与 owner link）、`p4 server`（前台）、`p4 status`、`p4 stop`（超 `--wait` 默认 10 s 后连带清理 status 列出的 session workers）、`p4 restart`、`p4 apply`、`p4 list`、`p4 paths`、`p4 restore`（通过 `ServerCommands` 调用 `backup` / `radius` 插件完成恢复，base 不直接 import 任何插件代码）。

---

## 2. 极简 Base（`apps/p4/src/`）与版本化插件 API

`apps/p4/src/` 只承载**插件加载之前必须存在的最小骨架**；只要修改了 base，就必须重启进程生效，而插件层的一切修改均通过 `p4 apply` 在线热替换。

### Base 核心模块分工

| 模块（`apps/p4/src/`） | 职责 |
|---|---|
| `bin.ts`、`supervisor.ts` | CLI 入口与后台守护进程。`supervisor.ts` 区分两种退出：启动监听前失败直接放弃；运行期崩溃按 1 s 起步指数退避至 30 s 重拉；收到主动重启退出码 `RESTART_EXIT`（75）立即重启。每次启动前通过 `takeStaged` / `completeStaged` 原子切入恢复目录（`server/`、`workers/`） |
| `local-socket.ts`、`files.ts` | `server.sock` / `supervisor.sock` 锁与命令通道、`PiDirs` 路径解析、私密落盘（`writePrivate` 临时文件 fsync + rename）与 `openPrivateStore` |
| `server.ts`、`worker.ts` | Server 与 Worker 启动引导、核心 facet（`serverCoreFacet`、`workerCoreFacet`）、`ServerRuntime` / `WorkerRuntime`、`admitRoute` 路由准入、`workerEnding`（3 s `FORCED_EXIT_MS` 强退兜底） |
| `app.ts` | 身份与宿主定义：`P4Principal`（`person` / `worker` / `server`，仅表身份，权限全由数据准入决定）、`callerKey`（同一人的多设备归一化为同一 `person:<id>`）、`KINDS`、基础路径常量（`SIGN_OUT_PATH`、`INVITE_PATH`） |
| `applying.ts`、`base-code.ts`、`apply-records.ts` | 串行 `ServerRuntime.apply` 通道、结果落盘 `server/last-apply.json`、base 文件变更检测（首次 apply 或打开 Plugins 页时记录，扫描带 3 分钟 `BASE_RECORD_MS` 熔断；发布版不监控源码） |
| `daemons.ts` | 解析 `pi-env` 原生守护进程二进制（`piEnvDaemons`）：优先 `P4_PI_ENV_DAEMONS`，其次源码检出的 `packages/env` cargo 构建产物，再次发布包随附的全平台 `bin/` |
| `install.ts`、`codemode-worker.ts` | 源码检出与发布包布局切换、worker 进程 `WORKER_V8_FLAGS`（含 `--liftoff-only` 控内存）、code mode 线程入口 |
| `installable.ts`、`web/` | 极薄页面宿主（`PageRoot` 槽位、`followLinks` 全局点击拦截、PWA manifest / 图标 / `sw.js` 离线启动壳、`engines.ts` 懒加载 KaTeX / Pele / Shiki） |
| `things/` | 134 个文件构成的共享领域模型与内存权限世界（见第 3 节） |
| `api/v1/` | 插件唯一允许导入的版本化公共接口层 |

### 版本化插件 API 与模块隔离契约

`apps/p4/package.json` 的 `exports` 明确划定了**宿主单例入口**与**按拷贝打包的插件契约**两条边界：

| 导入路径 | 映射源码 | 加载与热更新语义 | 内容范围 |
|---|---|---|---|
| `@earendil-works/p4/v1` | `apps/p4/src/api/v1/index.ts` | 宿主单例（base，改需 restart） | 跨端 browser-safe 基础面：`plugin()` 命名构造器、Chord 根导出（去除裸命名器）、`pi-schema`、typed brand IDs（`WorkspaceId` / `SessionId` / `ThingId` / `EpochMs` / `KindName`）、`defineFacet`、`Server`、`Session`、`contribute`、`until`、`withTicks`、Things 共享契约 |
| `@earendil-works/p4/v1/server` | `apps/p4/src/api/v1/server.ts` | Server 单例（base） | Chord HTTP、`ServerRuntime`、`WorkerRunners`/`WorkerRunnerWraps`、`ServerCommands`、`LinkOpened`、`SignedOutPageScripts`、`SessionAccess`、`piEnvDaemons`、pi-mcp/Durable/pi-ai 服务端面、`thingServer`/`Things`/`People`/`ThingRecords` |
| `@earendil-works/p4/v1/worker` | `apps/p4/src/api/v1/worker.ts` | Worker 单例（base） | `WorkerRuntime`、`WorkerBusy`、Durable/pi-ai worker 面、`piEnvDaemons`、`chord` 单次调用域、`hold`、`admitBySessionAccess` |
| `@earendil-works/p4/v1/web` | `apps/p4/src/api/v1/web.ts` | Page 单例（base） | Chord React bindings、`PageRoot`、`PageConnection`、`namedContext`、组件 tokens、路由/链接/sheet/popup/viewport hooks、`thingPage`/`appView`/`useThing`/`useWorkspace`/列表 hooks |
| `@earendil-works/p4/v1/testing` | `apps/p4/src/api/v1/testing.ts` | 测试专用 | `testPlugin`、`kindServer`、`testHarness`、`testServer`、`openPage`、`pageWorld`、`thingsStore`、`testModelProvider`、接口合规套件、typed `ids` |
| `@earendil-works/p4/v1/<plugin>` 与 `/v1/<facet>/<plugin>` | `apps/p4/plugins/*/contract*.ts` | **按拷贝打入调用方插件**（改即 live reload，无需 restart） | 内置插件对外公开的 kind、interface、component token、registry 与辅助函数；内部跨 facet 共享放在 `own*.ts`，禁止被其他插件导入 |

边界由自动化测试强制钉死：`apps/p4/test/api.test.ts` 保证 `/v1` 不含 Node 模块、worker 不触碰 `/v1/server`（避免把 HTTP 栈拉进每个 worker）；`apps/p4/test/api-surface.test.ts` 禁止插件以相对路径越界导入其他插件或 `src/`；`apps/p4/test/entry-points.test.ts` 钉住全部导出符号；`apps/p4/test/host-packages.test.ts` 钉住 Web 宿主共享包（React、`react-dom/client`、Elanor、Marked 等），非白名单子路径（如直接导入未声明的 `@base-ui/react/*` 子路径）会被 Chord 构建拒绝，防止打入第二份 React context。

---

## 3. Things 层（`apps/p4/src/things/`）：统一数据、权限与内存世界

Things 层作为核心 facet `pi.things` 运行在 base 内（Server 端与 Page 端），解决了多插件应用的根本难题：插件不再各自实现 ACL、成员管理、共享/归档/移动逻辑或列表缓存，而是将领域对象申报为 Kind，统一接入一套权限与投影内核。

### 四层核心概念

1. **Workspace（工作区树）**：以唯一无父节点根工作区 `PI_WORKSPACE`（存储名 `"Root"`，面向用户展示为 `"Global"`）为顶点的树。非叶工作区（如 `Project`）可嵌套子工作区；叶工作区（如 `SessionWorkspace`）不可再含子工作区。工作区可标为 `Private`（阻断上级非 Admin 角色继承），也可配置 `Opens with` 指定打开它的默认 App。
2. **Thing 与 Kind / Interface**：挂载在工作区中的领域记录（笔记本、模型提供方、机器、Agent Thing 等）。每个 Kind 由 `<plugin>Plugin.thing(short, def)` 声明，持有单一 Chord contract 与 `version`；多个 Kind 可实现同一多态 **Interface**（如 `MachineV1`），消费者通过 `thingAs` / `useThingAs` / `thingHarness(self, Interface, ...)` 面向接口编程。`override: true` 的 Kind 支持按层级就近覆盖与局部禁用（Disable here）。
3. **Role / Rung 与 Tick（权限模型）**：权限按 **Party**（个人、群组、某 session 的 `agent:<session>`）绑定在工作区或单个 Thing 的角色行上，分为五级 **Rung**（`None`、`Viewer`、`Participant`、`Editor`、`Admin`，另可扩展插件角色）。Kind 声明动词粒度的 **Tick**（如 `read`、`write`、无成员的 flag tick `work`），指明最低阶梯 `atLeast` 与适用对象 `for`（`"people"` / `"agents"` / `"all"`）。一个 caller 在某工作区对某 Thing 的最终权限被规约为一份完整展开的 **Answer**（含 tick 及其传递授予的全部 tick）。
4. **World（内存权限与视图引擎）**：由 `ThingsStore` 独占持有的内存态投影，基于 Chord **cached tables**（仅保留 `archivedAt === 0` 的活跃行与规则索引）实时维护，承载准入、列表与路径解析。

### 写入与发布管线（`store.ts` -> `checks.ts` -> `access-rules.ts` -> `world.ts`）

![Things 写入与内存 World 发布四步管线](figures/p4-things-write-pipeline.svg)

```text
caller write (Things / Workspace / People / Group)
  │
  ▼  ThingsStore.write (apps/p4/src/things/store.ts — 唯一内部写入者)
  ├─ 1. tx.check (checks.ts + access-rules.ts)
  │      在 SQLite 提交步内读取当前 cached tables：先验 caller 权限，再验树结构不变量
  │      （无存在性侧信道：缺失 / 隐藏 / 无权限一律返回完全一致的 denied）
  ├─ 2. 原子暂存行变更 (tree.ts / ticks.ts / people.ts / archive.ts / invites.ts)
  │      同事务登记持久化生命周期任务：
  │      pi.things.made / pi.things.retire (deleted + ThingCleanups) /
  │      pi.things.remove -> pi.things.gone (workspaceGone) / pi.things.sign-out (PersonsRemoved)
  ├─ 3. Chord 采纳提交到 caches -> self.subscribeCommit 触发 World.apply (world.ts)
  │      失效受影响子树 memo -> 增量重算/按 key 局部 patch 监听者与打开的 Selection 视图
  │      （所有变更帧在 write Promise resolve 之前即完成本机发布）
  └─ 4. 提交后刷新受影响的归档列表并取消已删 Thing 的待执行 made hooks
```

### 关键架构保证与成本模型

- **单一写入线与跨插件原子绑定**：`ThingsStore` 不导出给插件；需要与 Thing 生命周期原子绑定的外部数据（如 `secrets` 插件的密文凭证）通过 `ThingRecords` 在同一事务线上预约 token，并在 Thing 退役时由 `pi.things.retire` 依次触发 `deleted` 与各所有者的 `ThingCleanups`。
- **O(depth) 准入与无叶节点内存膨胀**：`apps/p4/src/things/access-rules.ts` 将同一套纯规则复用于两类读取器（World 内存 memo 与 `tx.check` 提交期快照）。`world.ts` 仅对容器工作区或被观察节点做 `#accessOf` 记忆化，从不为海量叶节点（如数千 session）常驻 memo；人或 Agent 的对象准入（`admission.ts` 读取 `Gives`）纯内存 O(1) 完成，零 SQL 查询。
- **归档、删除与工作区移动**：`archive.ts` 在单事务内对整个子树打同一 `archivedAt` 时间戳，活跃缓存立刻驱逐整棵子树并拒绝全部存量 hold；恢复精确还原该批次。`moveWorkspace` 单语句重写子树路径并清理跨管理域群组引用，`moveReport` 先跑同一权限校验再计算失权摘要与 `ThingReferences` 计数；页面端通过 `shown-targets.ts` 自动原地改写被移动目标的地址。
- **内置可计数遥测**：World 通过上下文遥测累计 `pi.things.world-attaches`、`world-asks`、`world-computes`、`world-lists`、`world-patches`、`world-paths`、`world-archived`、`archived-seeks`、`picker-reads` 与 `world-apply` 直方图，测试套件直接断言成本随“变更量”而非“整树规模”增长。

---

## 4. 31 个内置插件（`apps/p4/plugins/`）与三宿主 Facet 模型

`apps/p4/plugins/package.json` 以 `"chord": { "plugins": ["*"] }` 将整个目录声明为**单个 Chord 插件仓库**，其下 **31** 个子目录各为一个独立插件（无独立 `package.json`），每个插件最多包含三类宿主 facet：

- `server.ts`：每 Pi 运行一份，受信任，通过 `thingServer` / `workspaceServer` / `local` store 提供对象与路由（`/x/<plugin>/`）；
- `worker.ts`：每活跃 session 进程运行一份，以该 session 的 Agent 身份运行，通过 `thingTools`（acting kind）或 `thingHarness`（shaping part）向 Durable 注入能力；
- `web.tsx`：每浏览器 tab 运行一份，以当前登录人身份运行，通过 `thingPage` / `workspacePage` / `appView` / `Components` 贡献界面。

### 全部 31 个内置插件分组全景

| 分组 | 插件清单（共 31 个） | 关键架构角色与核心契约 |
|---|---|---|
| **运行时、控制与安全底座（6）** | `runner`、`control`、`sign-in`、`auth`、`secrets`、`backup` | `runner` 借 `LocalRunner` 实现**每 session 独立子进程**（60 s 启动超时、5 min 空闲回收、崩溃标记 failed 直到 retry/apply），支持 `WorkerRunnerWraps` 包装组合；`control` 承载 `p4 apply`、`ControlPlugins` 与 Agent 自举工具 `pi__control__plugins__{apply,restart}`；`sign-in` 纯 token 鉴权（**不用 Cookie**）、owner link 与邀请页；`auth` 外部 OAuth 浏览器回跳流；`secrets` 加密金库（`withSecret` 在 `finally` 清零明文、借 `ThingRecords` 随 Thing 清理）；`backup` 备份目标注册表、上传与原子暂存恢复 |
| **Things 页面与范本 Kind（2）** | `things`、`notes` | `things` 渲染 Settings / Share / Add / Invite / Manage / Move 对话框与人/群组页面；**`notes` 是官方指定的标准范本 Kind（model kind）**，完整示范 `NotesKind`、品牌 ID（`NotebookId`/`NoteId`）、`NotesStore` 索引命名查询、按调用者分页的 `listOf`、acting agent tools 与 `NotesScreen` |
| **Agent 运行时、会话与对话面（6）** | `harness`、`sessions`、`subagents`、`transcript`、`mentions`、`prompt` | `harness` 在 session worker 上启动 **Durable** 运行时，区分 **acting kind**（`thingTools`，按需单次调用，不长期持有）与 **shaping kind**（`thingHarness`，跟踪 `HeldThings` 变化并重算扩展），内建 **QuickJS-WASI code mode**（每脚本独立 worker thread、64 MiB 堆上限、按需懒启），提供 `pi.harness.things` 通用工作区工具、subagent 工具白名单与一次性 `reply` 扩展；`sessions` 定义 `SessionWorkspace`（`leaf: true, agent: true`）与固定 `AgentKind`（严格分离期望配置 `model`/`location`/`settings` 与 worker 上报观测态 `conversations`，由 Chord `ctx.incarnation` + `seq` 防旧 worker 覆写），提供 `SessionAccess` 路由准入、`AgentConversation`（单会话单订阅供多人共享）、`ReadAt` 单调递增已读标记与 `SessionPresence`/`SessionHere` 在场态；`subagents` 实现子代理工具、锚点/载体任务与 `SubagentsBar`；`transcript` 提供可按 token 替换的 `Transcript`/`SessionComposer`/`Composer`/`AttachDrop`、Elanor `Ticker`/`TextReveal`/`Marker`、4 档 `DetailLevel` 与仅按提交态计算的 `ConversationFigures`；`mentions` 负责 `@` 提及与 `/` 模板改写、在 worker 端以 Agent 权限展开并裁剪图片、下发页面前清空展开正文以省流量；`prompt` 管理用户指令、`AGENTS.md`、skills 与 prompt templates 开关 |
| **工具、执行环境与外部能力（10）** | `tools`、`environments`、`ssh`、`files`、`terminals`、`mcp`、`providers`、`radius`、`login-import`、`shell-env` | `tools` 提供 `read`/`write`/`edit`/`bash` 及可按层级覆盖的 `CodingToolsKind` 开关（局部方法 `switchTool` 防并行改写丢更新）；`environments` 定义 `MachineV1` 接口与 `ThisDevice` 实现，强制 `checkMachine` 规则（人需 `Use`、Agent 需 `Work`）、`Keeper` 复用连接、`MachineProcesses` 启动子进程并配看门狗防 worker 被 SIGKILL 后留孤儿进程；`ssh` 实现远程 SSH 机器 Kind；`files` 提供机器文件浏览/上传/下载路由、`Files`/`File` 面板、可扩展 `FileViewers` 与 25 MB 附件上传；`terminals` 通过机器上的 **`pi-env` 守护进程保活 PTY**（跨页面刷新、`p4 apply` 与 server 重启存活），提供 `terminal__*` 工具与基于 `pluginFile` 加载的 libghostty WASM 终端面板；`mcp` 同时支持 HTTP/本机 stdio MCP Server Kind（OAuth 存 Secrets）与 session 机器上的用户级 `mcp.json`（位于用户主目录 `.pi` 下的 `p4` 子目录）及项目 `.pi/mcp.json`，以 `mcp__<server>__<tool>` 暴露并利用 Durable pending namespaces 让连接中的工具调用自动等待；`providers` 定义 `ModelProviderV1` 接口与 `ModelPicker`；`radius` 对接 Radius 账号、同步机器/模型/MCP 并将本 Pi 注册给远程访问；`login-import` 与 `shell-env` 读取并持续追踪本机登录 shell 环境变量及 `auth.json` 中的 API Key |
| **应用外壳、布局与国际化（7）** | `chrome`、`home`、`coding`、`layout`、`preferences`、`host-bridge`、`translations-de` | `chrome` 渲染顶栏、应用切换器、`/me`、离线态与 owner Plugins 变更提示芯片；`home` 作为新 Pi 默认主页 `pi.home.app` 展示应用磁贴与引导卡；`coding` 实现主力应用 `pi.coding.app` 与 `Project` 工作区 Kind，其侧边栏采用无头纯函数模型 `railModelOf` + 可通过 `Components`（`replaces: true`）替换的 `RailView`/`RailRowView` + `CodingRailSections`/`Rows`/`Actions` 扩展点；`layout` 提供 `PaneLayout`（桌面分屏/标签、手机芯片条）与 `useStoredGrid`；`preferences` 管理版本化个人偏好；`host-bridge` 实现页面与原生桌面壳及 Radius 外框之间的双向握手/安全区/拖拽/登出通知协议，并维护供全部宿主复用的 `spec/fixture/` 合规测试集与 stand-in 页面；`translations-de` 通过向 `Translations` 注册词典提供德语支持（`npm run check:translations` 校验缺漏键） |

### Worker 准入与生命周期隔离

`apps/p4/src/server.ts` 的 `admitRoute` 强制单向隔离：**server 自身总可连通 worker，任意 worker 永不能连接另一个 session 的 worker**；人只有在 `SessionAccess` 持续返回非空（即对 session 的 `AgentKind` 拥有至少 `read` tick）时才被放行，权限被撤回立即切断。Worker 侧契约通过 `admitBySessionAccess` 自动把 `AgentKind` 上的 `read`/`send`/`stop`/`configure` 映射到 `AgentConversation` 等对象，且 `submit`/`withdraw` 拒绝 server 与 worker 自身调用（强制真实作者身份）。

---

## 5. Web UI（Elanor）与双原生桌面壳

### Web UI：Elanor React 19 + Base UI 与双端导航纪律

Web facet 基于 React 19、`@earendil-works/elanor-react`、`@base-ui/react` 与 `@earendil-works/design-tokens` 构建，关键工程约束集中在四处：

1. **首波（First Wave）与按需跟随**：所有组件通过 `useHeld` 共享同一对象的单一引用，离开后滞留 30 s（上限 32 条）实现零请求回退；读取 `listOf`/`whileFollowed` 成员必须在 hold 时显式声明 `follow` 集合，避免二次往返；带 `?view=` 的链接与 `Locate` 并行发起，实现单波打开（由 `apps/p4/test/open-request-waves.test.ts` 在 80 ms 模拟延迟下锁死波次）。
2. **主区域滚动与双端一致 Back 语义**：表单/布局形态由媒体查询 `useNarrowViewport()`（`<48rem`）在首帧前决定，面板内细节走 CSS `@container`；滚动发生在主区域容器而非 `document`，`chrome` 按 history entry 记录并恢复滚动位置。只有 `apps/p4/src/api/v1/web/page-history.ts` 的 history owner 可操作历史栈：`useSheet` 让抽屉/弹窗占一条历史记录以便物理 Back 先关弹窗，`usePopup` 让菜单随 Back/Forward 自动收起；内部链接一律写普通 `<a href={href(path)}>` 由全局 `followLinks` 原地接管，保留 Cmd/Ctrl-click 新标签页语义。
3. **Apps 调度与可离线安装**：全局 `appView` 根据 `pickApp` 规则（`?view=` -> `?app=` -> 路径上最深节点的 `Opens with` -> 目标默认 view）接管主区，并支持 `frame: "own"` / `frame: "app"` 接管或动态显隐 chrome。base 内置 `apps/p4/src/web/public/sw.js`（移植自 p2），缓存应用壳、内容哈希 bundle、tokens 与字体，永不缓存业务数据，保证断网后仍可启动壳并显示离线状态。
4. **懒加载渲染引擎**：KaTeX、Pele 与 Shiki 在 `apps/p4/src/web/engines.ts` 中以字面 `import()` 打成独立懒块，仅在遇到首个公式、图表或代码块时拉取，插件自身禁用动态 `import()`。

### 原生桌面壳对比：`apps/p4-mac` vs `apps/p4-windows`

两套原生壳共享同一套 `host-bridge` 协议（`apps/p4/plugins/host-bridge/spec/schemas.ts`、`conformance.json`）、同一套窗口恢复状态机（对照 `apps/p4/plugins/host-bridge/spec/reference-window.ts`）与 `signed-out` 覆盖层机制，按平台各自彻底原生化：

| 维度 | `apps/p4-mac`（macOS 原生壳） | `apps/p4-windows`（Windows 原生壳） |
|---|---|---|
| 技术栈与平台 | SwiftUI + SwiftUI `WebView` + `PiKit` SwiftPM 包（`Window/`、`Page/`、`Pi/`、`Installation/`）；**macOS 26.2+**（首个具备 Navigation API 的 WebKit 26.2），**Apple Silicon only** | **C# / .NET 10 / WinUI 3**（Windows App SDK 2.7）+ **WebView2**；无 Windows 依赖的核心库 `Pi.Core/` + 壳 `Pi/`；Windows 11 x64 & ARM64 |
| 分发与运行时打包 | 签名公证 DMG（<=100 MB）；`Contents/Resources/runtime/` 内嵌经 SHA-256 校验的官方 Node（`apps/p4-mac/scripts/node.env` 锁定 `v26.13.1`）、当前提交构建的 `p4` 及 `apps/p4-mac/scripts/pi-env-daemons.txt` 锁定的全平台 8 份 `pi-env` 二进制（当前钉在 `1.9.0`）。**永不从 `.app` 包内直接执行**：首次启动先建议移至 `/Applications`（`AppMove.swift`），再通过 `copyRuntime`（`Runtime.swift`）按 manifest SHA-256 **APFS 克隆**到 `~/Library/Application Support/Pi/Runtime/<key>/` 并逐文件校验，以登录 shell 环境拉起独立 supervisor 托管的 `p4 start` | 发布版启用 **Native AOT** 并由 `apps/p4-windows/Package/pack.ps1` 打为 x64+ARM64 双架构 **MSIX**（`.msixbundle`，包名 `Earendil.PiDev`，`runFullTrust` + `mediumIL` 写真实 `%LocalAppData%\Earendil.PiDev`）；开发态 unpackaged，支持从 macOS 借 `apps/p4-windows/tools/vm` 经 SSH 驱动 QEMU / Parallels 里的 Windows 11 VM 编译、测屏与打包 |
| 当前 Pi 连接形态 | 已接入本机 `p4`（经 `CommandChannel.swift` 访问 `<dataDir>/server.sock`，上限 252 B 路径；每 Pi 独立 `PiDataStore` 隔离 cookie/sign-in；支持多窗口共享同 Pi 登录态） | **当前为 Stand-in 阶段**：通过 `apps/p4-windows/Pi/StandInChannel.cs` 加载 `apps/p4/plugins/host-bridge/spec/fixture/` 的共享 `stand-in*.html` 验证桥接、安全区、无闪烁首帧、恢复与登出重登；生产路线为**远程 Pi 优先**（`IPiChannel`，ERNDL-1088 / ERNDL-1227），本机 Windows p4 等待 **ERNDL-1059** |
| 自更新机制 | **Sparkle 2.10.1**（`Updater.swift`），每 4 h 检查 `https://dl.earendil.com/pi-mac-dev/<channel>/appcast.xml`，EdDSA 验签、保留最近 7 版增量 delta、满一周温和提醒（`UpdateReminder.swift`） | Windows **`PackageManager`** 增量块下载（`DeferRegistrationWhenPackagesAreInUse` + `RegisterApplicationRestart("--updated")` + `ForceTargetAppShutdown`）；下载前先用 HTTP Byte-Range 读取 `AppxMetadata/AppxBundleManifest.xml` 校验包身份与发布者（`BundleManifest.cs`） |
| CI 与发布流水线 | `.github/workflows/p4-mac.yml`（7 job：`pick`/`test`/`build`/`smoke`/`release`/`verify`/`publish`），内置逐文件成分清单与预算门禁（`apps/p4-mac/scripts/contents.ts`、`payload-budget.txt`），发布至 `dl.earendil.com`。**当前自动触发（PR/push/nightly）已暂停，仅保留 `workflow_dispatch`**（`nightly` / `test` 频道） | 暂未接入 GitHub Actions，通过 Windows PC 或 Mac 宿主的 `apps/p4-windows/tools/vm`（`test`/`ui-test`/`package-test`/`update-test`）驱动 |

---

## 6. Agent 工程化的文档、工作流与门禁体系（`apps/p4/docs/`）

`apps/p4/docs/` 是仓库中面向编码 Agent 设计最成熟的一套工程文档体系：包含 **17 篇顶层 Markdown 文档**与 `apps/p4/docs/recipes/` 下的 **5 个可运行可测试范本插件**（`rc-counter`、`rc-gauge`、`rc-ops`、`rc-tally`、`rc-team`，由 `npm run test:recipes` 实测、并由 `npm run check:doc-imports` 校验文档内所有 `@earendil-works/p4/v1*` 导入符号真实有效）。根 `AGENTS.md` 的 `Working on p4` 强制要求：任何改动先读 `apps/p4/docs/README.md`，再按任务类型依序通读其指定路径。

### Token 预算化的任务阅读路径（`apps/p4/docs/README.md`）

文档按 `bytes / 3.5` 明确标出 token 预算，避免 Agent 在大规格书上耗尽上下文：
- **核心必读（Core，约 19k tokens）**：`README.md`（至 Lookup）+ `process.md` + `developing.md` + `names.md` + `plugins.md` + `testing.md`（至 Performance 前）；各任务再按需追加 1 篇领域指南（如写页面加 `page.md` 共 ~21k、写工具加 `harness.md` 共 ~24k、改存储加 `data.md` 共 ~19k）。
- **明确禁止通读的查表型大文件**：`target-api.md`（~119k tokens，按节检索；带 `(ERNDL-…, planned)` 标示未实现项）、`things-decisions.md`（~64k tokens，按编号检索）、Chord `design.md`/`decisions.md`、Durable `spec.md`。
- **文档与代码同提交且禁写行号**：`process.md` 规定文档只引用文件路径与符号名/测试名，严禁写行号，也不写历史 issue 号或评审轮次；指南附带显式 `Reference code`（可照抄范例）与 `Don't copy`（已知技术债黑名单）。

### 协作治理：`How we work` 与五级 `Who decides`（`apps/p4/docs/process.md`）

开发默认遵循**小步直推 `main` + 实机自举验证**（`apps/p4/docs/developing.md` 描述的 "Inside" / "Beside" 双模式：插件改动由 dev Pi 内的 Agent 边改边 `apply`；改 `src/` base 时改从稳定 Pi "Beside" 驱动 dev Pi，防止改坏 base 把自己的会话拉挂）。所有改动上线测试 Pi 经真实桌面与手机体验迭代后，再按影响面决定评审权限：

| 改动范围 | 决策与评审归属（`process.md` "Who decides"） |
|---|---|
| 自己的插件 | 作者自行决定 |
| 他人维护的插件 | 与维护该插件的人达成一致 |
| Base（`src/`，含 `src/things/`）与 `harness` | 任何人可改，push 前需 ping Mario 说明改什么与为什么；经两轮独立 Agent 评审（**Opus** 审设计契合与简洁度，**Astra** 审并发/故障/成本健壮性） |
| `/v1*` 公共 API（`target-api.md`）与术语命名（`names.md`） | Mario 裁决 |
| `packages/chord` 与 `packages/durable` | 动手前即需 Mario 同意（含 bug fix） |

### 存储演化、12 条测试铁律、变异检查与性能预算

| 工程支柱 | 权威文档 | 核心强制约束与量化基线 |
|---|---|---|
| **前向数据迁移** | `apps/p4/docs/data.md` | 任何表结构、`json()` 列、document、`thingValue` 或 kind input 改动必须递增版本并提供迁移（`evolveTable` / `migrate` / `accepts`），严禁原地修改已上线 schema；**无回滚迁移**（只能修补失败的 `rows` patch 前向恢复或回退整机备份）；每次迁移必须附带**用旧定义写行、关库、新代码重开读回**的测试 |
| **分级测试与 12 条规则** | `apps/p4/docs/testing.md` | 12 条硬规则：一规则一用例、只等效果不等时间（禁止 `setTimeout` 与单 wait 死线，靠 `--test-timeout=120000` + `within()` 兜底）、完整权限矩阵、使用中热重载、SQLite `assertPlans` 禁临时 B-tree、遥测计数锁成本、`WeakMap` 缓存 GC 验证、串行与 4 路并发全绿、无资源泄漏、评审复现转测试、以及规则 12 **变异检查（mutation check）**。当前共 **24 份 `mutations.ts`**（22 个内置插件 + `apps/p4/test/mutations.ts` + `apps/p4/test/things/mutations.ts`），由共享运行器 `apps/p4/test/mutate.ts` 在隔离副本中验证每条突变都能被精确断言文案 `fails` 捕获。测试基础设施通过 Chord `BuildMemo` 在单测试进程内复用 page base 构建，并用单进程 Chromium 隔离多 `browserContextId` |
| **16 个基准与 55 MiB 预算** | `apps/p4/docs/performance.md` | `apps/p4/bench/` 下共 **16** 个基准文件（`apply`、`archive`、`backup`、`codemode`、`environments`、`harness`、`lists`、`move`、`providers`、`route`、`runner`、`session-lists`、`sessions`、`skeleton`、`things`、`transcript`；注：`apps/p4/README.md` 漏列了 `move.ts` 仅写 15 个，`performance.md` 列出全部 16 个），配套 `npm run bench:compare` 做 A/B 回归判定与二分定位。硬指标：发布布局下**单 session worker 静置 USS 内存上限 55 MiB**（由 `bench/harness.ts` 10 worker 实测，`WORKER_BUDGET_MIB`）。单测只锁工作量计数/查询计划/帧渲染比，时间和内存只进 bench |
| **决策记录台账** | `apps/p4/docs/things-decisions.md` | 记录 Things 层与 target-api 背后的历史裁决（后条胜前条，冲突时以 `target-api.md` 为准）。**已核验差异**：文件首部说明写着 "items 1 to 247"，但正文实际连续编号已推进至 **#260**（新增 13 条未同步更新页首范围）；早期条目保留了分家前的 `p3` 命名，阅读时按编号对应 `names.md` 转换 |

## 锚点

- 入口与清单：`apps/p4/README.md`、`apps/p4/package.json`、`apps/p4/plugins/package.json`
- Base 与 Things 核心：`apps/p4/src/bin.ts`、`apps/p4/src/supervisor.ts`、`apps/p4/src/server.ts`、`apps/p4/src/worker.ts`、`apps/p4/src/local-socket.ts`、`apps/p4/src/things/store.ts`、`apps/p4/src/things/checks.ts`、`apps/p4/src/things/access-rules.ts`、`apps/p4/src/things/world.ts`
- 文档与范本：`apps/p4/docs/README.md`、`apps/p4/docs/process.md`、`apps/p4/docs/developing.md`、`apps/p4/docs/plugins.md`、`apps/p4/docs/data.md`、`apps/p4/docs/testing.md`、`apps/p4/docs/performance.md`、`apps/p4/docs/things.md`、`apps/p4/docs/base.md`、`apps/p4/docs/harness.md`、`apps/p4/docs/sessions.md`、`apps/p4/docs/page.md`、`apps/p4/docs/apps.md`、`apps/p4/docs/things-decisions.md`、`apps/p4/docs/recipes/`
- 桌面壳与 CI：`apps/p4-mac/README.md`、`apps/p4-mac/scripts/pi-env-daemons.txt`、`apps/p4-mac/scripts/node.env`、`.github/workflows/p4-mac.yml`、`apps/p4-windows/README.md`、`apps/p4-windows/Pi/StandInChannel.cs`、`apps/p4/plugins/host-bridge/spec/fixture/`
- 根级规则：`AGENTS.md`（`Working on p4` 节）

<!-- archive -->
## 版本史

- **v1.8.0（起源）**：`614cf8d33` 将原 `apps/p3` 的 base、`runner`/`control` 插件、测试 harness、skeleton bench 与发布脚本逐字拷贝创建 `apps/p4`（保留逐 commit 差异对照），随后 `6015d6bc4` 更名为 `@earendil-works/p4`、`p4` 命令、默认端口 `8799`（与当时 p3 的 `8789` 并行运行）。
- **v1.9.0（转正与文档重组）**：`apps/p3` 在 `14a5a08fe` 被整体移除，`apps/p3-mac` 与 `apps/p3-windows` 分别迁移重命名为 `apps/p4-mac`（`6fbf28e5a`）与 `apps/p4-windows`（`d9e6d5421`），`apps/p4` 成为唯一 Pi Roam 系旗舰应用。同期 `apps/p4/docs/` 全面重组：`process.md` 重写为 `How we work`，旧的 `chord-practices.md`、`kind-pattern.md`、`tutorial/` 删除，新增 `developing.md`、`plugins.md`、`data.md`、`base.md`、`things.md`、`harness.md`、`sessions.md`、`page.md`、`apps.md` 与 `recipes/`；新增 `.github/workflows/p4-mac.yml`（后于 `cc85b02d6` 暂停自动触发，仅留 `workflow_dispatch`）。
- **v1.9.1 → v1.10.0（完善与收口）**：数据目录由早期 `~/.pi/p4/<name>` 迁至对齐 `packages/env/docs/paths.md` 的四类平台目录；内置插件扩展至 31 个、24 份 `mutations.ts`、16 个基准；Chord 引入 host package 非白名单子路径拒绝与页面 ES module 懒块，支撑 `apps/p4/src/web/engines.ts` 懒加载 KaTeX/Pele/Shiki。详见 [`../_change_log/0017-v1.7.0-to-v1.8.0.md`](../_change_log/0017-v1.7.0-to-v1.8.0.md)、[`0018`](../_change_log/0018-v1.8.0-to-v1.9.0.md)、[`0019`](../_change_log/0019-v1.9.0-to-v1.9.1.md)、[`0020`](../_change_log/0020-v1.9.1-to-v1.10.0.md)。
<!-- /archive -->

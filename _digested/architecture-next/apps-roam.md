# apps/roam：Pi Roam 旗舰产品线（`@earendil-works/pi-roam` + roam-mac + roam-windows）

## 为什么值得先花 30 秒看清这张图

如果你是冲着 `coding-agent` CLI 进的这个仓库，很容易误判全仓重心。实际上，仓内规模最大、演进最快的现役产品线是 **`apps/roam` 家族**（开发期代号 `p4`，现已正式更名并锁步发布为 `@earendil-works/pi-roam`）——它在尝试解一个更棘手的工程题：**一个人一台本机常驻 server，怎么同时跑几十个可热重载插件、让每个活跃 session 进程隔离又控住内存（≤ 55 MiB USS）、还让浏览器与双原生桌面壳共用一套权限与 UI 契约？**

答案是极简 **Base**（改了必须重启）+ **44 个 Chord 插件**（`pi-roam apply` 热重载）+ **Things 统一权限世界**。先看下面这张拓扑图，再决定你要往哪一层深潜。

![apps/roam 进程拓扑与 Base / Plugin 热更新边界](figures/p4-process-topology.svg)

## 先记住四条反直觉的边界

- **仓内主力不在 `packages/coding-agent`，而在 `apps/roam`**：`apps/roam`（4,734 跟踪文件 / 4,316 `.ts/.tsx`）+ `apps/roam-mac`（275 文件）+ `apps/roam-windows`（185 文件）已是仓内最大应用栈；根 `npm run check` 的 14 步并行管线已直接纳入 `apps/roam`（4 步 `roam` 检查），测试则仍走独立的 `cd apps/roam && npm test`。
- **本机控制通道不走 HTTP、不传 token**：POSIX 上 `pi-roam` CLI 直接走 `0700` 私有目录下的 Unix socket（OS 用户即信任边界）；Windows 上使用 Named Pipe 并在请求前校验数据目录中的密钥（但命令行仍会提示 `Pi Roam on Windows is in progress (ERNDL-1059)`，SSH 宿主拒绝连接）。
- **插件之间互不直接 `import` 内部代码**：`server.ts` / `worker.ts` / `web.tsx` 只允许导入 `@earendil-works/pi-roam/v1*` 版本化入口；宿主单例（改需 restart）和按拷贝打入的插件契约（改即 live reload）在构建期就被测试钉死。
- **多插件应用的 ACL 与缓存只实现一次**：插件把领域对象申报为 Kind，统一挂载到 `pi.things`——不自己写权限检查，也不各自维护列表缓存。

> 下面是完整的技术深水区（运行时硬要求、目录安全不变量、Base 分工、Things 管线、44 插件分组、原生壳对比与 12 条测试铁律）。历史原型 p2 与已删 p3 见 [`./apps-p2-legacy.md`](./apps-p2-legacy.md)。

---

## 深水区：完整架构与工程契约

`apps/roam` 家族（`apps/roam` + `apps/roam-mac` + `apps/roam-windows`）是仓库内规模最大的应用产品线：`apps/roam` 含 **4,734** 个跟踪文件（**4,316** 个 `.ts/.tsx`、**44** 个内置插件目录、**30** 篇 docs md、**27** 份 `mutations.ts`）；`apps/roam-mac` 含 **275** 个跟踪文件；`apps/roam-windows` 含 **185** 个跟踪文件。它也是 `packages/chord`（v2）、`packages/durable`、`packages/env` 与 `packages/mcp` 共同汇聚的目标应用实现（[target-api](../../apps/roam/docs/target-api.md)）。

> `apps/roam` 是锁步发布的 npm 包 `@earendil-works/pi-roam`（其余 4 个 `apps/*` 为 `private` 目录），根 `npm run check` 已纳入 `roam biome` / `roam tsc` / `roam machine paths` / `roam mutation paths` 四步并行检查；测试仍由 `cd apps/roam && npm test` 独立执行。历史上的 p3 与现役原型 p2 见 [`./apps-p2-legacy.md`](./apps-p2-legacy.md)。

## 1. 架构定位、运行前提与本地信任边界

`apps/roam/README.md` 将 Pi Roam 定性为 **"One Pi per person"**：每个人在自己机器上运行一个长期驻留的 server，每个活跃 session 按需拉起一个独立的 worker 进程，业务域几乎全部下沉为可热重载的 Chord 插件；客户端既可以是浏览器页面，也可以是原生桌面壳（`apps/roam-mac`、`apps/roam-windows`）或通过 Radius 接入的远程帧壳。

### 运行时与浏览器硬要求

| 维度 | 硬要求 | 关键说明 |
|---|---|---|
| Node 运行时 | **`>=26.15.1`**（`apps/roam/package.json` `engines`） | 源码直接以 `--conditions=source` + Node 原生类型擦除执行；发布版通过 `apps/roam/scripts/build-release.ts` 打包，`npm run release:roam:local` 本地发布 |
| 浏览器能力 | 必须支持 **Navigation API** | Chrome 102+、Safari 26.2+、Firefox 147+；缺失时页面直接提示不支持。历史栈与抽屉/弹窗回退完全建立在单一 history owner 上 |
| 默认端口与多 Pi | 默认 Pi 名 `default`，端口 `8799` | 其余命名 Pi（`--pi <name>`）首次启动分配空闲端口并写入 `port.json`（若 `pi.json` 未指定 `port`）；`--port <n>` 单次覆盖 |
| 平台目录布局 | 对齐 `packages/env/docs/paths.md` | 按用途拆为 `config` / `data` / `state` / `cache` 四类目录；`--dir <path>` 合并到单目录 |
| 本机命令通道 | POSIX Unix Domain Socket（`server.sock`、`supervisor.sock`）/ Windows Named Pipe | Windows 上命令先打印 `Pi Roam on Windows is in progress (ERNDL-1059)`，SSH 宿主暂拒，server 通过数据目录密钥自证身份 |

### 四类平台目录与安全边界

`apps/roam/src/files.ts` 将每个 Pi 的文件按操作系统惯例拆分，并由 `pi-roam paths [--pi <name>] [--json]` 输出：

| 类别 | 内容 | macOS（不读 `XDG_*`，保证 Finder 启动的 Mac App 与 CLI 路径一致） | Linux / 其余 POSIX（绝对路径 `XDG_*` 可覆盖） | 对本机 Agent 的可见性 |
|---|---|---|---|---|
| `config` | `pi.json`、用户自写 `plugins/` | `~/.config/pi/server/<name>` | `$XDG_CONFIG_HOME/pi/server/<name>`（默认 `~/.config/...`） | 可见（允许 Agent 协作开发插件） |
| `data` | SQLite store、sign-ins、sockets、`plugin-sources/`、`plugin-copies/` | `~/Library/Application Support/Pi/pis/<name>` | `$XDG_DATA_HOME/pi/pis/<name>`（默认 `~/.local/share/...`） | 隐藏（`MachineHost.hidden`） |
| `state` | `logs/server.log` | `~/Library/Logs/Pi/pis/<name>` | `$XDG_STATE_HOME/pi/pis/<name>`（默认 `~/.local/state/...`） | 隐藏（`MachineHost.hidden`） |
| `cache` | Node compile cache | `~/Library/Caches/Pi/pis/<name>` | `$XDG_CACHE_HOME/pi/pis/<name>`（默认 `~/.cache/...`） | 运行期缓存 |

安全不变量（`apps/roam/src/files.ts`、`apps/roam/src/local-socket.ts`）：

1. **OS 用户即本机信任边界**：`pi-roam` CLI 通过私有 `0700` 数据目录下的 `server.sock` 与 server 以单次 JSON 请求/响应通信，不走 HTTP、不传 token。同 OS 用户的进程（含本机工具与插件）可执行 `stop`/`apply`，其他 OS 用户被文件系统权限拦截。
2. **目录、插件根与设备策略防护**：每次启动将数据与状态目录收紧为私有权限，拒绝父目录非本人/root 所有或全局可写且无 sticky bit。对可由他用户（`o+w` 或非私有组 `g+w`）写入的 `config` 或插件根直接拒绝启动。`config` 文件同时支持设备策略（Linux `/etc/pi/`、macOS managed preferences `com.earendil.pi`、Windows `HKLM\SOFTWARE\Policies\Pi\Policy`），并在启动时验证策略源。
3. **Socket 路径长度与竞争保护**：通过 Chord 原子接管 `server.sock` / `supervisor.sock` 防止崩溃后双起。若 socket 路径超过平台上限（macOS 103 字节、Linux/Android 108 字节），自动在用户临时目录或 `$XDG_RUNTIME_DIR` 下创建无状态短符号链接绑定；锁本体仍留在原数据目录。
4. **Windows 与迁移说明**：旧 `~/.pi/p4/<name>` 布局需手动迁移（见 `apps/roam/README.md` 与 `docs/migrate.md`）。Windows 上内置密钥金库仍受 profile ACL 保护而未加密，SSH 远程宿主暂拒（**ERNDL-1059**）。

### 进程拓扑与 CLI

```text
pi-roam CLI (bin.ts) ── Unix socket / Named Pipe ──► supervisor.ts
                                                          │ (crash backoff 1s..30s / RESTART_EXIT=75)
browsers / roam-mac / roam-windows ── WebSocket /chord ─► server.ts [Host: Server()]
                                                             │ 1 IPC link per active session
                                                             ▼
                                                      worker.ts [Host: Session({ session })]
                                                             │ on-demand Worker thread
                                                             ▼
                                                      QuickJS-WASI codemode VM (64 MiB cap)
```

`apps/roam/src/bin.ts` 提供命令：`pi-roam`（默认后台启动并打印端口与 owner link）、`server`（前台）、`status`、`stop`（超 `--wait` 后连带清理 status 列出的 session workers）、`restart`、`apply`、`list`、`paths`、`config [check]`（分层配置与设备策略检查），以及 `plugin {new,check,off,on,list,install,remove,update,retry,check-updates,sources}` 插件源管理命令集。

---

## 2. 极简 Base（`apps/roam/src/`）与版本化插件 API

`apps/roam/src/` 只承载**插件加载之前必须存在的最小骨架**；只要修改了 base，就必须重启进程生效，而插件层的一切修改均通过 `pi-roam apply` 在线热替换。

### Base 核心模块分工

| 模块（`apps/roam/src/`） | 职责 |
|---|---|
| `bin.ts`、`supervisor.ts` | CLI 入口与后台守护进程。`supervisor.ts` 区分启动监听前失败与运行期崩溃（退避重拉），收到主动重启退出码立即重启。每次启动前原子切入恢复目录 |
| `local-socket.ts`、`files.ts` | `server.sock` / `supervisor.sock` 锁与命令通道、平台目录解析、私密落盘与私有 SQLite 打开 |
| `server.ts`、`worker.ts` | Server 与 Worker 启动引导、核心 facet、`ServerRuntime` / `WorkerRuntime`、`admitRoute` 路由准入、`workerEnding` 强退兜底 |
| `app.ts` | 身份与宿主定义：`PiRoamPrincipal`（`person` / `worker` / `server`，仅表身份，权限全由数据准入决定）、`callerKey`、`KINDS`、基础路径常量 |
| `applying.ts`、`base-code.ts`、`apply-records.ts` | 串行 `ServerRuntime.apply` 通道、结果落盘、base 文件变更检测（发布版不监控源码） |
| `daemons.ts` | 解析 `pi-env` 原生守护进程二进制（`piEnvDaemons`）：优先 `PI_ROAM_PI_ENV_DAEMONS`，其次源码检出的 `packages/env` cargo 构建产物，再次发布包随附的全平台 `bin/` |
| `install.ts`、`codemode-worker.ts` | 源码检出与发布包布局切换、worker 进程 V8 flags（控内存）、code mode 线程入口 |
| `installable.ts`、`web/` | 极薄页面宿主（`PageRoot` 槽位、`followLinks` 全局点击拦截、PWA manifest / `sw.js` 离线启动壳、`engines.ts` 懒加载 KaTeX / Pele / Shiki） |
| `things/` | **207** 个文件构成的共享领域模型与内存权限世界（见第 3 节） |
| `api/v1/` | 插件唯一允许导入的版本化公共接口层 |

### 版本化插件 API 与模块隔离契约

`apps/roam/package.json` 的 `exports` 明确划定了**宿主单例入口**与**按拷贝打包的插件契约**两条边界：

| 导入路径 | 映射源码 | 加载与热更新语义 | 内容范围 |
|---|---|---|---|
| `@earendil-works/pi-roam/v1` | `apps/roam/src/api/v1/index.ts` | 宿主单例（base，改需 restart） | 跨端 browser-safe 基础面：`plugin()`、Chord 根导出（含 `uuidv7`）、`pi-schema`、typed brand IDs、`defineFacet`、`Server`、`Session`、`contribute`、`until`、`withTicks`、Things 共享契约 |
| `@earendil-works/pi-roam/v1/server` | `apps/roam/src/api/v1/server.ts` | Server 单例（base） | Chord HTTP、`ServerRuntime`、`WorkerRunners`/`WorkerRunnerWraps`、`ServerCommands`、`LinkOpened`、`SignedOutPageScripts`、`SessionAccess`、`piEnvDaemons`、pi-mcp/Durable/pi-ai 服务端面、`thingServer`/`Things`/`People`/`ThingRecords` |
| `@earendil-works/pi-roam/v1/worker` | `apps/roam/src/api/v1/worker.ts` | Worker 单例（base） | `WorkerRuntime`、`WorkerBusy`、Durable/pi-ai worker 面、`piEnvDaemons`、`chord` 单次调用域、`hold`、`admitBySessionAccess` |
| `@earendil-works/pi-roam/v1/web` | `apps/roam/src/api/v1/web.ts` | Page 单例（base） | Chord React bindings、`PageRoot`、`PageConnection`、`namedContext`、组件 tokens、路由/链接/sheet/popup/viewport hooks、`thingPage`/`appView`/`useThing`/`useWorkspace`/列表 hooks |
| `@earendil-works/pi-roam/v1/web/kit` | `apps/roam/src/api/v1/web-kit.ts` | Page 单例（base） | 页面 UI 组件与布局工具套 |
| `@earendil-works/pi-roam/v1/testing`（及 `/page`、`/register`） | `apps/roam/src/api/v1/testing*.ts` | 测试专用 | `testPlugin`、`kindServer`、`testHarness`、`testServer`、`openPage`、`pageWorld`、`thingsStore`、`testModelProvider`、第三方插件仓 ESM TS 加载钩子（`testing-register.ts`）与页面 stand-in 入口（`testing-page.ts`） |
| `@earendil-works/pi-roam/v1/<plugin>` 与 `/v1/<facet>/<plugin>` | `apps/roam/plugins/*/contract*.ts` | **按拷贝打入调用方插件**（改即 live reload，无需 restart） | 内置插件对外公开的 kind、interface、component token、registry 与辅助函数；另有 `./tsconfig.plugin.json`、`./biome.plugin.json` 供外部插件仓继承 |

边界由自动化测试强制钉死：`apps/roam/test/api.test.ts` 保证 `/v1` 不含 Node 模块、worker 不触碰 `/v1/server`；`apps/roam/test/api-surface.test.ts` 禁止插件以相对路径越界导入其他插件或 `src/`；`apps/roam/test/entry-points.test.ts` 钉住全部导出符号；`apps/roam/test/host-packages.test.ts` 钉住 Web 宿主共享包（结合 Chord 1.11.0 的 `HostExports` 在构建期静态拦截缺失导出）。

---

## 3. Things 层（`apps/roam/src/things/`）：统一数据、权限与内存世界

Things 层（共 **207** 个文件）作为核心 facet `pi.things` 运行在 base 内（Server 端与 Page 端），解决了多插件应用的根本难题：插件不再各自实现 ACL、成员管理、共享/归档/移动逻辑或列表缓存，而是将领域对象申报为 Kind，统一接入一套权限与投影内核。

### 四层核心概念

1. **Workspace（工作区树）**：以唯一无父节点根工作区 `PI_WORKSPACE` 为顶点的树。非叶工作区（如 `Project`）可嵌套子工作区；叶工作区（如 `SessionWorkspace`）不可再含子工作区。工作区可标为 `Private`（阻断上级非 Admin 角色继承），也可配置 `Opens with` 指定打开它的默认 App。
2. **Thing 与 Kind / Interface**：挂载在工作区中的领域记录。每个 Kind 由 `<plugin>Plugin.thing(short, def)` 声明，持有单一 Chord contract 与 `version`；多个 Kind 可实现同一多态 **Interface**（如 `MachineV1`），消费者面向接口编程。`override: true` 的 Kind 支持按层级就近覆盖与局部禁用。
3. **Role / Rung 与 Tick（权限模型）**：权限按 **Party**（个人、群组、某 session 的 `agent:<session>`）绑定在工作区或单个 Thing 的角色行上，分为五级 **Rung**（`None`、`Viewer`、`Participant`、`Editor`、`Admin`，另可扩展插件角色）。Kind 声明动词粒度的 **Tick**，最终权限被规约为一份完整展开的 **Answer**。
4. **World（内存权限与视图引擎）**：由 `ThingsStore` 独占持有的内存态投影，基于 Chord **cached tables** 实时维护，承载准入、列表与路径解析。

### 写入与发布管线（`store.ts` -> `checks.ts` -> `access-rules.ts` -> `world.ts`）

![Things 写入与内存 World 发布四步管线](figures/p4-things-write-pipeline.svg)

```text
caller write (Things / Workspace / People / Group)
  │
  ▼  ThingsStore.write (apps/roam/src/things/store.ts — 唯一内部写入者)
  ├─ 1. tx.check (checks.ts + access-rules.ts)
  │      在 SQLite 提交步内读取当前 cached tables：先验 caller 权限，再验树结构不变量
  │      （无存在性侧信道：缺失 / 隐藏 / 无权限一律返回完全一致的 denied）
  ├─ 2. 原子暂存行变更
  │      同事务登记持久化生命周期任务：
  │      pi.things.made / pi.things.retire / pi.things.remove -> pi.things.gone / pi.things.sign-out
  ├─ 3. Chord 采纳提交到 caches -> self.subscribeCommit 触发 World.apply (world.ts)
  │      失效受影响子树 memo -> 增量重算/按 key 局部 patch 监听者与打开的 Selection 视图
  └─ 4. 提交后刷新受影响的归档列表并取消已删 Thing 的待执行 made hooks
```

### 关键架构保证与成本模型

- **单一写入线与跨插件原子绑定**：`ThingsStore` 不导出给插件；需要与 Thing 生命周期原子绑定的外部数据通过 `ThingRecords` 在同一事务线上预约 token，退役时由 `pi.things.retire` 清理。
- **O(depth) 准入与无叶节点内存膨胀**：`apps/roam/src/things/access-rules.ts` 将同一套纯规则复用于 World 内存 memo 与 `tx.check` 提交期快照；`world.ts` 不为海量叶节点常驻 memo；人或 Agent 的对象准入纯内存 O(1) 完成。
- **归档、删除与工作区移动**：移动工作区时执行 Share 权限检查（决策 #273）；单事务打 `archivedAt` 并驱逐活跃缓存；`moveReport` 在执行前给出失权摘要与引用计数。
- **内置可计数遥测**：World 通过上下文遥测累计 attaches / asks / computes / lists / patches / paths 等指标，测试套件断言成本随变更量而非整树规模增长。

---

## 4. 44 个内置插件（`apps/roam/plugins/`）与三宿主 Facet 模型

`apps/roam/plugins/package.json` 以 `"chord": { "plugins": ["*"] }` 将整个目录声明为**单个 Chord 插件仓库**，其下 **44** 个子目录各为一个独立插件（无独立 `package.json`），每个插件最多包含三类宿主 facet：`server.ts`、`worker.ts`、`web.tsx`。

| 分组 | 插件清单（共 44 个） | 关键说明 |
|---|---|---|
| **运行时、控制、安全与调试（7）** | `runner`、`control`、`sign-in`、`auth`、`secrets`、`backup`、`debug` | `runner` 借 `LocalRunner` 维护每 session 独立子进程；`control` 承载 `pi-roam apply` 与插件管理；`sign-in` 纯 token 鉴权；`secrets` 加密金库；`backup` 备份与暂存恢复；`debug` 调试面 |
| **Things 页面、范本与文档（5）** | `things`、`markdown-documents`、`canvas`、`html-widgets`、`docs` | **`markdown-documents`（原 `notes` 演进而来）是官方指定的标准范本 Kind**；`canvas` 与 `html-widgets` 提供协作画布与 HTML 微件；`docs` 将随包发布的 `SHIPPED_DOCS` 以 `pi:<topic>` 工具暴露给每个 Pi 里的 Agent |
| **Agent 运行时、会话与对话面（9）** | `harness`、`sessions`、`subagents`、`agent-to-agent`、`transcript`、`mentions`、`prompt`、`context`、`model-tools` | `harness` 在 worker 上驱动 Durable 运行时与 QuickJS-WASI codemode（已支持 parking）；`sessions` 管理 `SessionWorkspace` / `AgentKind` / 在场与已读；`agent-to-agent`、`context`、`model-tools` 扩展跨 Agent 协作与上下文工具面 |
| **工具、执行环境与外部能力（13）** | `tools`、`environments`、`ssh`、`files`、`terminals`、`mcp`、`providers`、`radius`、`shell-env`、`git`、`vcs`、`ports`、`search` | `environments` / `ssh` / `terminals` / `files` 全面复用 `pi-env`（含 `pi-env http` 转发远端 URL MCP）；`git` / `vcs` / `ports` / `search` 为代码仓、端口转发与全局检索插件 |
| **应用外壳、布局、引导与国际化（10）** | `chrome`、`home`、`coding`、`commands`、`layout`、`preferences`、`onboarding`、`public-address`、`host-bridge`、`translations` | `translations` 替代原 `translations-de`，`commands` / `onboarding` / `public-address` 提供命令、引导与公网入口（总计 7+5+9+13+10 = **44** 个内置插件目录） |

---

## 5. Web UI（Elanor）与双原生桌面壳

### Web UI：Elanor React 19 + Base UI 与双端导航纪律

Web facet 基于 React 19、`@earendil-works/elanor-react`、`@base-ui/react` 与 `@earendil-works/design-tokens` 构建：

1. **首波（First Wave）与按需跟随**：所有组件通过 `useHeld` 共享单一引用；`apps/roam/test/open-request-waves.test.ts` 锁定打开波次。
2. **主区域滚动与双端一致 Back 语义**：历史栈仅由 `apps/roam/src/api/v1/web/page-history.ts` 独占操控。
3. **Apps 调度与可离线安装**：base 内置 `apps/roam/src/web/public/sw.js` 缓存应用壳与内容哈希 bundle，永不缓存业务数据。
4. **懒加载渲染引擎**：KaTeX、Pele 与 Shiki 在 `apps/roam/src/web/engines.ts` 中以字面 `import()` 懒加载。

### 原生桌面壳对比：`apps/roam-mac` vs `apps/roam-windows`

两套原生壳共享同一套 `host-bridge` 协议（`apps/roam/plugins/host-bridge/spec/`）：

| 维度 | `apps/roam-mac`（macOS 原生壳，275 文件） | `apps/roam-windows`（Windows 原生壳，185 文件） |
|---|---|---|
| 技术栈与平台 | SwiftUI + `PiKit` SwiftPM 包；macOS 26.2+（Navigation API WebKit 26.2），Apple Silicon | C# / .NET 10 / WinUI 3 + WebView2；`Pi.Core/` + `Pi/`；Windows 11 x64 & ARM64 |
| 运行时与 `pi-env` 打包 | `apps/roam-mac/scripts/pins/pins.env` 锁定 `NODE_VERSION=v26.15.1`（全平台 SHA-256 校验）；**`pi-env` daemon 改为由 workflow 直接从发布 commit 构建（`env-daemons.yml` 带 `stamp`），不再从 npm 搬运 pin** | Native AOT + MSIX（`.msixbundle`）；`apps/roam-windows/tools/vm` 支持从 macOS 驱动 Win11 VM 编译与验收 |
| 连接形态与自更新 | 本机 `pi-roam`（`server.sock`）+ Sparkle 2.10.1 | `StandInChannel.cs` 复用 `host-bridge` fixture；远程 Pi 优先路线 |
| CI 与发布流水线 | `.github/workflows/pi-roam-mac-release.yml` + `pi-roam-release.yml`（取代原 `p4-mac.yml`），校验脚本含 `verify-release.sh`、`smoke-app.sh`、`contents.sh` | `.github/workflows/pi-roam-windows-{build,ci,release,verify}.yml`（4 条独立 workflow） |

---

## 6. Agent 工程化的文档、工作流与门禁体系（`apps/roam/docs/`）

`apps/roam/docs/` 共含 **30** 篇 Markdown 文档（23 篇顶层 `.md` + `recipes/` 下 **8** 个可运行范本插件：`rc-approvals`、`rc-counter`、`rc-desk`、`rc-gauge`、`rc-ops`、`rc-pad`、`rc-tally`、`rc-team`）。新增随包发布与用户向文档包括 `pi-roam.md`、`install.md`、`migrate.md`、`radius-sharing.md`、`ui-extension-points.md`、`writing-plugins.md`。根 `AGENTS.md` 的 `Working on Pi Roam` 节强制要求改动前先读 `apps/roam/docs/README.md`。

| 工程支柱 | 权威文档 | 核心约束与量化基线 |
|---|---|---|
| **前向数据迁移** | `apps/roam/docs/data.md` | 任何表结构 / document / `thingValue` 改动必须递增版本并提供迁移与旧库重开测试；配合 Chord **store schema v4** 干净首版历史 |
| **分级测试与变异检查** | `apps/roam/docs/testing.md` | 12 条硬规则；共 **27** 份 `mutations.ts`，共享运行器 `apps/roam/test/mutate.ts`；根 `npm run check` 直接运行 `roam mutation paths` 锁死突变目标行；浏览器/本机 daemon 开关为 `PI_ROAM_BROWSER_TESTS=1`、`PI_ROAM_LOCAL_PI_ENV=1`、`PI_ROAM_PI_ENV_DAEMONS`、`PI_ROAM_FACET_CACHE` |
| **性能基准与 55 MiB 预算** | `apps/roam/docs/performance.md` | `apps/roam/bench/` 下共 **18** 个顶层 `.ts` 基准（含新增 `deletion.ts`、`terminals.ts`），单 worker 静置 USS 预算 55 MiB |
| **决策记录台账** | `apps/roam/docs/things-decisions.md` | 文件首部说明仍写着 `items 1 to 247`，正文实际连续编号已推进至 **#273** |

## 锚点

- 入口与清单：`apps/roam/README.md`、`apps/roam/package.json`、`apps/roam/plugins/package.json`
- Base 与 Things 核心：`apps/roam/src/bin.ts`、`apps/roam/src/supervisor.ts`、`apps/roam/src/server.ts`、`apps/roam/src/worker.ts`、`apps/roam/src/local-socket.ts`、`apps/roam/src/things/store.ts`、`apps/roam/src/things/checks.ts`、`apps/roam/src/things/access-rules.ts`、`apps/roam/src/things/world.ts`
- 文档与范本：`apps/roam/docs/README.md`、`apps/roam/docs/pi-roam.md`、`apps/roam/docs/process.md`、`apps/roam/docs/developing.md`、`apps/roam/docs/plugins.md`、`apps/roam/docs/writing-plugins.md`、`apps/roam/docs/data.md`、`apps/roam/docs/testing.md`、`apps/roam/docs/performance.md`、`apps/roam/docs/install.md`、`apps/roam/docs/migrate.md`、`apps/roam/docs/radius-sharing.md`、`apps/roam/docs/ui-extension-points.md`、`apps/roam/docs/things-decisions.md`、`apps/roam/docs/recipes/`
- 桌面壳与 CI：`apps/roam-mac/scripts/pins/pins.env`、`apps/roam-mac/scripts/verify-release.sh`、`apps/roam-mac/scripts/smoke-app.sh`、`apps/roam-mac/scripts/contents.sh`、`.github/workflows/pi-roam-release.yml`、`.github/workflows/pi-roam-mac-release.yml`、`.github/workflows/pi-roam-windows-ci.yml`、`apps/roam-windows/Pi/StandInChannel.cs`
- 根级规则：`AGENTS.md`（`Working on Pi Roam` 节）

<!-- archive -->
## 版本史

- **v1.8.0（起源）**：`614cf8d33` 将原 `apps/p3` 的 base、核心插件与测试 harness 逐字拷贝创建 `apps/p4`，随后更名为 `@earendil-works/p4`、默认端口 `8799`。
- **v1.9.0（转正与文档重组）**：`apps/p3` 在 `14a5a08fe` 移除，`apps/p3-mac` / `apps/p3-windows` 迁为 `apps/p4-mac` / `apps/p4-windows`；文档体系重写为 `How we work` 与 `recipes/`。
- **v1.9.1 → v1.10.0**：迁至四类平台目录，内置插件扩至 31 个、24 份 `mutations.ts`、16 个基准、决策至 #260。
- **v1.10.0 → v1.11.0（正式更名与发布为 Pi Roam）**：`apps/p4*` 正式更名 `apps/roam*` 并锁步发布 `@earendil-works/pi-roam@1.11.0`（`engines.node >= 26.15.1`，4,734 文件 / 44 插件 / 30 docs md / 27 `mutations.ts` / 18 bench / 决策至 #273）；根 `npm run check` 纳入 4 步 `roam` 并行检查；新增 `pi-roam-release.yml`、`pi-roam-mac-release.yml` 与 4 个 `pi-roam-windows-*.yml` workflow（替代 `p4-mac.yml`），Mac 应用与 CLI 改用发布 commit 直接构建的 `pi-env` daemon；环境变量与 CLI 前缀统一为 `PI_ROAM_*` / `pi-roam`。详见 [`../_change_log/0021-v1.10.0-to-v1.11.0.md`](../_change_log/0021-v1.10.0-to-v1.11.0.md)。
<!-- /archive -->

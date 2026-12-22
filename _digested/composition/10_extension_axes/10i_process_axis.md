# 10i. 第八根轴：进程 / 环境轴（Chord v2）

前七条轴都建立在“全部代码挤在同一个 `coding-agent` 进程、共享同一个 `ExtensionAPI`”的前提上。一旦应用需要常驻 server、每会话独立 worker 进程、浏览器视图或沙箱 TUI，单进程扩展模型就不够用了——这就是横切前七轴的**第八根轴（Chord v2）**。

- **按 host 拆 facet，共享只留 `contract.ts`**：插件目录内 `<kind>.ts(x)`（或 `chord.plugins` 清单）各自跑在所属 host，彼此禁止直接 import 实现代码。
- **通信与权限统一走对象引用 + link protocol v5**：`local()`/`remote()`、`defineTable()`/`defineDocument()`、`defineRegistry()` 与 principal/ticks 准入一起支撑按 host 热重载。
- **CLI 用户日常无需碰这一层**：单机 `pi` 定制全在轴 1–7；构建多端常驻应用（如 `apps/roam`）时才从第一天决定 `server.ts` / `worker.ts` / `web.tsx` 的归属。

## 用户问题

当系统不再把 agent、服务端权威状态、持久存储和 UI 塞在同一个进程里——例如 server 常驻主机、每个会话一个独立 worker 进程、前端跑在浏览器或沙箱 TUI——“扩展”这个概念还成立吗？它和 `packages/coding-agent` 的前七条轴是什么关系？

## 第八根轴是什么

前七条轴（[10a–10g](./README.md)）有一个共同前提：代码跑在**同一个 coding-agent 进程**里、共享**同一个 `ExtensionAPI` 实例**。第八根轴把这个前提拿掉了。

**轴 8（进程 / 环境轴）：把同一个 feature 的实现按 host 拆成多个 facet，各自运行在所属进程或环境中（server、worker、browser page、sandboxed TUI），通过 `@earendil-works/chord` 的对象契约、registry 与 link protocol v5 互联，并支持按 host 热重载。**

早期基于 `FacetApi` / `ServiceMode` / `PI_EXPERIMENTAL=1` 的旧版 Chord v1 原型及示例插件 `pi-example-plugin`、旧 `mobile-handoff` 规格文档均已删除并被 **Chord v2** 全面取代。现役运行时在 `packages/chord`（**27** 个导出子路径，含 `./files`），现役完整应用落在 `apps/roam`（与 `apps/p2` 并行演进；核心代理循环由 `packages/durable` 提供）。

## Chord v2 的核心原语

在 Chord v2（`packages/chord/README.md`、`packages/chord/docs/design.md`）中，应用由跨进程存活的**对象（object）**与声明式的**facet**组成：

| 原语 | 作用 |
|---|---|
| `local()` / `remote()` / `method()` | 声明对象契约：名称、筛选实例的 `params`、所属 host、状态与方法成员、版本号。所有契约参数与返回值使用 `@earendil-works/pi-schema` 构建 JSON Schema |
| `defineFacet((host, self) => ...)` | 定义插件在某个 host 上的声明：只同步调用 `host.serve`、`self.contribute`、`host.references`，由 Chord 负责按需激活与销毁 |
| `createHost()` | 创建运行对象与加载 facet 的宿主；调用方永远拿到引用（reference），本地与跨链接（`memoryLinkPair`、`ipcLink`、`webSocketLink`）接口一致，释放最后一个引用即回收对象 |
| `defineDocument()` / `defineTable()` | 持久化状态载体：文档是命名 JSON 值，表支持事务写入、实时查询（`self.query`）与命名查询（`self.queries` / `self.list`），运行在可移植 SQLite / 存储层之上 |
| `defineRegistry()` | 跨插件协作的注册表（如 HTTP 路由 `Http`、页面视图、工具贡献）；插件卸载或重载时其贡献自动撤回 |
| `defineJob()` | 归属于对象、生命周期长于单次方法调用的后台作业 |
| **Principal 与 ticks 准入（admission）** | 每次调用都携带 principal；链接层盖章，服务端按 principal key 缓存对象并通过 ticks / 准入规则决定可见性与操作权限 |
| **Link protocol v5** | 跨进程通信线协议（`PROTOCOL_VERSION = 5`，`packages/chord/src/data/errors.ts`），承载引用绑定、增量 delta 同步（`@earendil-works/chord/delta`）、流控与 `hold.rebind` |
| **按 host 热重载** | `@earendil-works/chord/plugins`（esbuild 构建）逐 host 替换插件代码；宿主进程保持运行，存储、连接与可恢复的后台工作尽量保留 |

## 目录插件模型（Folder Plugins 与 `chord.plugins`）

在 Chord v2 中，插件以目录（或单文件 `<name>.<kind>.ts`）组织，按 host 拆成不同的 facet 入口文件（见 `packages/chord/docs/plugin-authoring.md`）：

```text
plugins/
├── package.json              # { "chord": { "plugins": ["*"] } } 声明仓库内的插件目录
└── markdown-documents/       # 一个插件目录（以 apps/roam/plugins/markdown-documents/ 为例，原 notes）
    ├── contract.ts           # 各 host 共享的数据契约（仅数据与 schema）
    ├── store.ts              # 服务端持久化表结构与查询
    ├── server.ts             # server facet：对象权威、权限 ticks、列表服务
    ├── worker.ts             # worker facet：向会话内 Durable agent 贡献工具/prompt/钩子
    └── web.tsx               # page facet：浏览器端 React/Elanor 视图
```

- **发现规则**：插件根目录的每个子目录是一个仓库；若 `package.json` 含 `"chord": { "plugins": [...] }`（支持路径、glob 与 `!` 排除，如 `apps/roam/plugins/package.json` 的 `["*"]`），则按清单发现多个插件，否则仓库本身即一个插件（先找顶层 `<kind>.ts(x)`，再找 `src/`）。
- **单文件插件**：在非仓库根目录下放置 `hello.server.ts`、`hello.web.tsx` 即可组成无外部依赖的 `hello` 插件，日后需要扩展时可直接升级为 `hello/` 目录。
- **隔离边界**：插件之间不能直接 import 彼此的实现代码，只能通过 `contract.ts` 与注册表交互；在 Node 端，worker 进程按会话隔离（`@earendil-works/chord/workers`），终端客户端界面运行在独立沙箱子进程（`@earendil-works/chord/tui` + `@earendil-works/chord/tui/launcher`）。

## `apps/roam` 中的三宿主落点

`apps/roam`（见 `apps/roam/docs/README.md`）完整展示了轴 8 在生产架构中的分工：

| Host | Facet 文件 | 职责 |
|---|---|---|
| **Server** | `server.ts` | 常驻单机服务端：持有 things 模型、SQLite 表与文档、ticks 准入与权限判定、列表查询与 HTTP 路由 |
| **Session Worker** | `worker.ts` | 每会话一个独立 worker 进程：运行 `@earendil-works/pi-durable` agent，插件在此贡献 agent 工具、prompt 区块、钩子与 codemode 能力 |
| **Page / TUI Surface** | `web.tsx` / `tui.ts` | 客户端界面：浏览器侧通过 `@earendil-works/chord/web` + `@earendil-works/chord/react` 持有远程引用与实时订阅；终端侧通过沙箱子进程渲染 |

## 与前七轴的关系：横切，而非并列

| 维度 | 轴 1–7（`coding-agent` 扩展） | 轴 8（`chord` + `p4` facet 插件） |
|---|---|---|
| 切分对象 | 能力挂到 agent 循环的哪个接口 | 同一 feature 的代码跑在哪个进程 / 环境 |
| 载体单位 | 单个 TS 文件或 Pi package（`export default function (pi)`） | 目录插件的多个 facet（`server.ts`、`worker.ts`、`web.tsx`、`tui.ts`） |
| 通信方式 | 共享内存中的 `ExtensionAPI` 与 `EventBus` | `@earendil-works/pi-schema` 契约、注册表与 link protocol v5 |
| 状态持久 | 会话 JSONL 中的 `CustomEntry`（`appendEntry`）或磁盘文件 | Chord `defineDocument` / `defineTable`（SQLite）与 Durable 持久存储 |
| 适用场景 | 定制单机 CLI `pi` 的工作流、命令、工具与 TUI | 构建多进程、多客户端（Web / 桌面 / 终端）、可热重载的完整 Pi 应用 |

## 对配置决策的意义

- 如果你使用的是 **`pi` CLI（`packages/coding-agent`）**：日常配置与定制全部落在前七条轴（`.pi/extensions/`、`settings.json`、`mcp.json`、Pi packages），**不需要**直接配置 Chord facet。
- 如果你在构建或扩展 **多端 / 常驻服务架构（`apps/roam`、`apps/p2` 或基于 `packages/chord` + `packages/durable` 的自建宿主）**：轴 8 就是核心扩展边界——从设计第一天起就要决定哪些状态属于 `server.ts`、哪些工具属于 `worker.ts`、哪些视图属于 `web.tsx`。

## 锚点

- `packages/chord/README.md`：Chord v2 **27** 个导出子路径与快速上手
- `packages/chord/docs/design.md`：Chord v2 设计规范（对象、引用、准入、表与查询、插件重载、HTTP/worker、TUI 沙箱）
- `packages/chord/docs/plugin-authoring.md`：目录插件布局、`chord.plugins`、facet 编写规则与 live query 约束
- `packages/chord/src/data/errors.ts`：`PROTOCOL_VERSION = 5`
- `apps/roam/docs/README.md`、`apps/roam/plugins/package.json`、`apps/roam/plugins/markdown-documents/`：三宿主（server / worker / web）插件参考实现
- [`architecture-next/chord.md`](../../architecture-next/chord.md) 与 [`extensions/02-Expansion/2.5_second_axis_facets.md`](../../extensions/02-Expansion/2.5_second_axis_facets.md)

## 最小例证

**例证 1（最小 Chord v2 facet）**：用 `local("example.greeter", { version: 1, params: { language: str() }, members: { ... } })` 声明契约，在 `defineFacet((host) => host.serve(Greeter, ...))` 中提供实现；调用方通过 `host.get(Greeter, { language: "de" }, context)` 拿到活引用，无论是同进程还是跨 WebSocket/IPC 链接调用方式完全一致。

**例证 2（跨三宿主的真实插件）**：`apps/roam/plugins/markdown-documents/`（原 `notes`）用 `contract.ts` 定义文档类型，用 `server.ts` 持有持久化表与按 caller 权限过滤的分页列表，用 `worker.ts` 向会话里的 Durable agent 暴露工具，用 `web.tsx` 渲染界面——删掉其中任意一个 facet，其他宿主依然各自运行。

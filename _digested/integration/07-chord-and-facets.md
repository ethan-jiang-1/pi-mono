# 07 Chord 与 Facets：Track 2 架构导航与 v1 历史归档

> **路由声明**：本页最初记录的是 v0.85.1 的 Chord v1（`defineService` / `createFacetHost`）静态取证；该体系已完全删除并被 **Chord v2** 取代。下文给出面向当前集成者的核心澄清、术语区分与 live 架构文档路由，历史演变收拢在末节「版本史」。

## 先澄清三条最容易踩错的事实

1. **`defineService` 在 Chord v2 中不存在。**
   Chord v1 的 `defineService`、`createFacetHost`、`createRemoteServiceBinding`、`replicatedState` 与 `$chord.` 保留前缀均已彻底删除。Chord v2 的公开原语是：
   - 对象契约：`local()`、`remote()`（含 `method()`、`ticks`、`listOf()`、`whileFollowed()`、`ordered()`、`cached()`）
   - 宿主与插件片段：`createHost()`、`defineFacet()`、`defineRegistry()`
   - 持久化状态与后台工作：`defineDocument()`（v1.8.0 由 `defineState` 改名）、`defineTable()`、`defineJob()`、derives 与 `WatchHandle`
   - 文件夹插件（v1.9.0 起）：仓库根 `package.json` 的 `chord.plugins` 列出插件目录，插件按其在插件根内的文件夹路径命名（如 `notes`、`acme-suite/polls`），不再使用每插件一个 `package.json`。
2. **`packages/coding-agent` 不依赖 `@earendil-works/chord` 或 `@earendil-works/pi-durable`。**
   如果你只做 Track 1 集成（`pi-coding-agent` 的 SDK、RPC 或 `core/extensions` 扩展），完全不需要接触 Chord。当前仓库里 `@earendil-works/chord` 的消费方只有 4 个工作区成员：[`packages/durable`](../../packages/durable/package.json)、[`packages/env`](../../packages/env/package.json)、`apps/p2` 与 `apps/roam`。
3. **Chord v2 严格守住最小依赖边界。**
   [`packages/chord/test/boundary.test.ts`](../../packages/chord/test/boundary.test.ts) 以可执行测试保证：`packages/chord` 在整个 Pi 工作区里**仅允许依赖** `@earendil-works/pi-schema` 与 `@earendil-works/pi-telemetry` 两个零依赖叶包（另声明 3 个按需导入的 optional peer：`esbuild`、`ws`、`react`），并对外提供 **27** 个 subpath exports（含 `./files`）。

## 术语区分：`core/extensions` 扩展 vs Chord v2 插件与 Facet

虽然两套机制都服务于"把第三方功能接进系统"，但它们服务于不同的轨道、代码形态与运行拓扑，不可混为一谈：

| 维度 | Track 1：`core/extensions` 扩展 | Track 2：Chord v2 插件与 Facet |
|---|---|---|
| 归属 | `packages/coding-agent/src/core/extensions/` | [`packages/chord/`](../../packages/chord/README.md)（应用无关）+ `apps/roam` 等宿主应用 |
| 作者入口 | `export default function (pi: ExtensionAPI)` 单进程工厂 | 仓库根 `chord.plugins` 声明文件夹插件，按 host kind 编写 `defineFacet((host) => ...)` 与 `local()`/`remote()` 契约 |
| 运行拓扑 | 单个本地进程内同步加载 | 多进程分布（server、按地址按需启动的 worker、浏览器 tab、沙箱 TUI），由宿主应用构建（esbuild）并按 host 逐个 rollout 热重载 |
| 安装与信任 | 用户本机放入 `~/.pi/agent/extensions/` 或 `<cwd>/.pi/extensions/` | 由宿主应用经 `@earendil-works/chord/plugins` 发现、安装（`installPlugin`）、构建与分发；客户端 surface 只加载服务端下发的脚本 |
| 与 `pi-coding-agent` 的关系 | 唯一面向 `pi-coding-agent` 的官方扩展机制 | 独立于 `pi-coding-agent`，与 `@earendil-works/pi-durable`、`@earendil-works/pi-env` 组成 Track 2 |

## 集成者决策速查

| 你的问题 | 下一步去哪 |
|---|---|
| 我只想把 pi 当本地 agent 引擎嵌入产品（SDK / RPC）或写 `pi` 扩展 | 留在 Track 1，读 [`01-start-here.md`](01-start-here.md) 与 [`03-runtime-api.md`](03-runtime-api.md)，无需关心 Chord |
| 我想理解 Chord v2 的对象、引用、文档、表缓存、热重载、HTTP/Workers/Surfaces 与协议 v5 | 读 [`../architecture-next/chord.md`](../architecture-next/chord.md) |
| 我想做崩溃可续跑会话、挂起工具审批（Signals/ToolPark）或多种存储后端（SQLite/JSONL/IndexedDB/`StoreStorage`） | 读 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md) |
| 我想看 Chord v2 + Durable + pi-env 如何拼成完整多进程应用（`apps/roam`、`apps/p2` 与桌面壳） | 读 [`../architecture-next/apps-roam.md`](../architecture-next/apps-roam.md) |
| 我需要远程工作区（SSH / relay 执行文件、命令、PTY 与 MCP 进程） | 读 [`packages/env/README.md`](../../packages/env/README.md) |

## Live 架构与源码锚点

语料内权威文档（Track 2）：

- Chord v2 架构全景：[`../architecture-next/chord.md`](../architecture-next/chord.md)
- Durable 会话契约与存储层：[`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md)
- `apps/roam` 与 `apps/p2` 应用层架构：[`../architecture-next/apps-roam.md`](../architecture-next/apps-roam.md)

仓库内 Chord v2 权威源码与文档：

- 入口总览与 27 个 subpath 表：[`packages/chord/README.md`](../../packages/chord/README.md)
- 设计总纲、决策日志与分片计划：[`packages/chord/docs/design.md`](../../packages/chord/docs/design.md)、[`packages/chord/docs/slices.md`](../../packages/chord/docs/slices.md)
- 插件编写与构建教程：[`packages/chord/docs/plugin-authoring.md`](../../packages/chord/docs/plugin-authoring.md)、[`packages/chord/docs/guide-plugins-hosts/book.md`](../../packages/chord/docs/guide-plugins-hosts/book.md)
- 根导出与 delta 原语：[`packages/chord/src/index.ts`](../../packages/chord/src/index.ts)、[`packages/chord/src/delta/index.ts`](../../packages/chord/src/delta/index.ts)、[`packages/chord/src/delta/README.md`](../../packages/chord/src/delta/README.md)
- 依赖边界守卫测试与变更记录：[`packages/chord/test/boundary.test.ts`](../../packages/chord/test/boundary.test.ts)、[`packages/chord/CHANGELOG.md`](../../packages/chord/CHANGELOG.md)
- Workspace 依赖接入点：[`packages/durable/package.json`](../../packages/durable/package.json)、[`packages/env/package.json`](../../packages/env/package.json)

## 版本史

<!-- archive -->
以下为本页原 v0.85.1 静态取证与 v1 → v2 演进摘要，所涉旧路径与旧 API 均已删除，仅作历史背景保留：

- **v0.85.1（Chord v1 初始形态）**：`packages/chord` 刚从早期 Pi 实验代码提炼出来，当时零 Pi 依赖、以 `esbuild` 作为唯一运行依赖并导出 `./bundler` 与 `./node`。核心原语是 `defineService`、`defineFacet`、`createFacetHost`、`createRemoteServiceBinding`、`replicatedState` 以及 `$chord.service` 控制通道；`packages/coding-agent/src/experimental/services/`、`packages/protocol`、`packages/client`、`packages/server` 与 `packages/agent/src/harness/` 曾依赖它。
- **v1.0.0**：`packages/agent` 收缩为最小内核，删除 `packages/agent/src/harness/` 与 `packages/agent/docs/`（包括早期的 `plugins.md`、`rpc.md`、`mobile-handoff/` 规格树）；持久会话能力迁入 `packages/durable`；Chord delta 从 6 动词扩展到 7 动词（新增数组重排 `m`），`replicatedState` 改为 `change`/`replace` copy-on-write 语义。
- **v1.2.0**：整体删除 `packages/protocol`、`packages/client`、`packages/server` 与 `packages/coding-agent/src/experimental/{services,durable,mini}`；`packages/coding-agent` 解除对 `chord` 的依赖；Chord 重写，删除 `PLANNING.md`、`defineService`、`createFacetHost`、`./bundler` 与 `src/api.ts`。
- **v1.4.0–v1.5.1**：`packages/chord` 接入 `@earendil-works/pi-telemetry` 与 `@earendil-works/pi-schema` 并承接 SQLite 驱动；v1.5.1 起 Chord v2 转正为唯一运行时，旧 v1 代码（`src/old`/`test/old`/`docs/old`）整体删除，无自动迁移路径。
- **v1.6.0–v1.10.0**：Chord v2 补齐 admission、named queries、ticks 权限模型（替代旧 grantable/flags）、`listOf`/`whileFollowed`、cached tables（`self.cache` + `tx.check`）、ordered members、`defineDocument`（替代 `defineState`）、文件夹插件（`chord.plugins`，取消 per-plugin `package.json`）、link 协议 v5、ES module 页面 base bundle 与懒加载 chunk、host package 子路径构建防重检查以及 `AppApi.files`。
- **v1.11.0**：store schema 升至 **v4**（link 协议仍 **v5**）；contract schema 懒校验、`watch()` 首跑失败等待初值（**ERNDL-1797**）；新增 `CodeCache`、`HostExports`（**ERNDL-1887**）、`FacetCache`、`fetchPlugin`/`FetchRefused`（**ERNDL-1737**）、`select`/`applyOnly`/stack `shadowed`（**ERNDL-1839**）、`@earendil-works/chord/files`（27 导出）、`ctx.admittedOrigin`、`uuidv7()`、`followedNames()`、`host.usableRegistry()`、`reloadState()` 与磁盘比对 dirty 标记（**ERNDL-1781**）。
<!-- /archive -->

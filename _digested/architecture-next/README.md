# architecture-next：新架构层（Chord v2 / Durable / Schema / Env / Apps）

> **基线 `v1.10.0`（`23b38e60d`）**。本目录收纳 pi-mono 中跨越单包边界的新架构主干与产品应用层，共 **6 篇现役专章 + 2 份归档记录**。历史演进细节见文末 [版本史](#版本史)。

单机 CLI 可以靠一个 JSONL 文件和一个进程闭环，但只要系统要同时承载多设备接入、插件热重载、进程崩溃恢复与远程执行环境，单进程模型就会在授权、存储一致性与代码更新三个点上同时失灵。本目录拆解 pi-mono 为解决这组两难而构建的**第二条技术栈**。

![architecture-next：现代持久栈分层与专章地图](figures/architecture-next-overview.svg)

先记住四条边界：

- **依赖单向自下而上**：`pi-schema` / `pi-telemetry` → `chord`（v2）→ `durable` + `env` → `apps/p4` 家族；`coding-agent` 不经由这条栈。
- **`packages/env` 依赖 `durable`，而非相反**：远程执行桥通过一致性测试与 `NodeExecutionEnv` 保持语义等价，单向复用其契约与流式原语。
- **新开发重心在 `apps/p4`，不在 `apps/p2`**：`apps/p2` + `p2-mac` 是带警告的过渡原型，`apps/p3` 三件套已删除或更名迁移。
- **2 份归档桩勿当现役文档读**：`apps-p2-p3.md` 只保留防断链重定向，`server-and-experimental-services.md` 记录早期已删 server 栈。

---

## 深水区：专题地图与启动方式

## 一句话主线

pi-mono 在 `v1.10.0` 形成**两条并行技术栈**，各自消费底层的 `pi-schema`、`pi-telemetry` 与 `pi-ai`：

1. **CLI / SDK / RPC 栈**：`packages/ai` → `packages/agent`（6 文件纯循环核）→ `packages/coding-agent`（`AgentSession` + JSONL `SessionManager` + `pi-tui` + `pi-mcp` + `pi-codemode`）。**`coding-agent` 不依赖 `chord` 与 `durable`**。
2. **多进程持久应用栈（主力演进重心）**：`packages/schema` + `packages/telemetry` → `packages/chord`（v2 唯一运行时，370 源文件 / 87.3k LOC）→ `packages/durable`（持久会话与任务调度，5 存储后端）+ `packages/env`（TS 客户端 + Rust 2024 `pi-env` daemon）→ `apps/p4`（153.9k LOC，31 插件）+ `apps/p4-mac` / `apps/p4-windows`（原生桌面壳）；旧原型 `apps/p2` + `apps/p2-mac` 处于过渡淘汰期。

## 专题地图

| 主题 | 对应源码面 | 角色与核心机制 | 文档 |
|---|---|---|---|
| **apps/p4 家族** | `apps/{p4,p4-mac,p4-windows}` | **现役主力产品**（约 166.8k 非测试核心 LOC，含 `p4-mac/scripts/` 约 168.8k，Node `>=26.3.1`）：极简重启基座 `src/`、Things/World/Grants/Ticks 数据与权限层、31 个内置文件夹插件、Elanor React 19 + Navigation API UI、macOS SwiftUI 壳（捆绑 Node + `p4` + `pi-env` daemon pin）与 Windows WinUI 3 Native AOT 壳；17 篇任务路由文档 + `How we work` 流程 + 260 条决策 | [apps-p4.md](./apps-p4.md) |
| **Chord v2** | `packages/chord` | 跨进程对象与热重载插件运行时（唯一版本，v1 已删；87.3k LOC > `coding-agent`）：`pi-schema` 契约 + `Brand`、`defineDocument`、Ticks 准入、link 协议 **v5**、cached tables + `tx.check`、ordered members、`chord.plugins` 文件夹布局、ESM lazy 页面 bundle、`AppApi.files`、26 个子路径与实验性 `/sync`。消费者：`durable`、`env`、`p2`、`p4` | [chord.md](./chord.md) |
| **Durable & Storage** | `packages/durable` | 持久会话事实层与 Harness 运行时（26 harness 文件、`spec.md` 7,397 行）：**5 种存储后端**（Memory / IndexedDB / JSONL / SQLite schema **v3** / `StoreStorage`）、group commit 与延迟落盘、`ToolPark` 可挂起工具 + Signals + Gates + `hookTask()`、Cloudflare DO `onWake`、`@earendil-works/pi-images`、`pi.tool` **v5** 与 pending namespaces。消费者：`env`、`p2`、`p4` | [durable-and-storage.md](./durable-and-storage.md) |
| **pi-schema** | `packages/schema` | 零依赖、无 `eval` 闭包 JSON Schema 编译器（8.5 KB min+gzip，Draft 2020-12/7，2,222/2,223 官方套件通过，TypeBox `Static` 兼容）；仅 `.`（预算 10 文件禁 `./formats`）与 `./formats` 两个导出；被仓内 **6** 个包依赖（**不含 `codemode`**） | [schema.md](./schema.md) |
| **pi-env** | `packages/env` | 跨机器/本机执行环境（TS 客户端 + Rust 2024 `pi-env` daemon）：SSH bootstrap 与 `pi-env agent`（Radius relay + 后量子 `X25519MLKEM768` TLS）、`fsyncdir`、`openProcess`、`keptPty`（4 MiB 环形缓冲）、`openFileSearch`（`nucleo`）、OS 标准平台路径（`docs/paths.md`）、8 目标交叉构建 | [env-daemon.md](./env-daemon.md) |
| **apps/p2 旧原型** | `apps/{p2,p2-mac}` | 过渡原型（"will be gone soon"，48 插件、Web + `--permission` 沙箱 TUI + 语音服务、独立 pre-commit check、`p2-mac-nightly.yml`），含 `apps/p3*` 于 v1.9.0 删除史 | [apps-p2-legacy.md](./apps-p2-legacy.md) |
| **归档重定向：apps-p2-p3** | — | 保留原路径防历史入站链接失效，路由至 `apps-p4.md` 与 `apps-p2-legacy.md` | [apps-p2-p3.md](./apps-p2-p3.md) |
| **归档删除记录：server 栈** | — | `packages/{protocol,client,server}` 与 `coding-agent/src/experimental/services/` 于 v1.2.0 整体删除记录 | [server-and-experimental-services.md](./server-and-experimental-services.md) |

## 怎么跑起来

- **coding-agent CLI / TUI**：按根 `README.md` 常规方式（`npm install --ignore-scripts` → `npm run build` → `./pi-test.sh`）；它是独立栈，**不依赖 `chord` 或 `durable`**。
- **apps/p4**：需 Node `>=26.3.1` 与支持 Navigation API 的浏览器；先在根构建 `pi-env` daemon（`npm --prefix packages/env run build:daemon`），再按 `apps/p4/README.md` / `apps/p4/docs/developing.md` 启动（默认端口 `8799`）。`apps/p4` 在根 `check`/`test.sh` 之外，自带 `cd apps/p4 && npm run check` 与 `npm test`。
- **apps/p2（旧原型）**：先构建 `pi-env` daemon，再 `cd apps/p2 && npm start`（详见 [apps-p2-legacy.md](./apps-p2-legacy.md)）；自带 `cd apps/p2 && npm run check` / `npm test`。
- **durable / chord / schema / env 作为库**：阅读各包 `README.md` 与规范文档（`packages/chord/docs/{design,decisions,slices,plugin-authoring}.md` + 98 份 `test/examples/`；`packages/durable/docs/{spec,group-commit,suspendable/spec}.md` + 48 份 `test/examples/`）。

---

## 版本史

<!-- archive -->
- **v1.0.3 → v1.2.0**：两次整块删除——experimental server 栈（`packages/{server,client,protocol}`，`7472cda0d`，161 文件 −21,561；`packages/` 13→11）与 chord 的旧 facet/service 运行时（`0104fef1e`，换成 chord2 typed host runtime）。见 [server-and-experimental-services.md](./server-and-experimental-services.md) 与 [_change_log/0009](../_change_log/0009-v1.0.3-to-v1.2.0.md)。
- **v1.4.0 → v1.5.0**：新增 `packages/schema`（11→12 包）；chord 分化出 `./next`（v2 首次导出）与 v1 并存；durable 重写存储提交契约（`Storage.commit(batches, ...)`、watch 窗口化）。见 [_change_log/0011](../_change_log/0011-v1.4.0-to-v1.5.0.md)。
- **v1.5.0 → v1.6.1**：chord v2 转正、v1 删除；durable 可挂起工具（`ToolPark`/Signals/Gates）；1.6.1 全 API tagged-union 扫荡；`apps/` 层出现（p2、p3、p2-mac）。见 [_change_log/0012](../_change_log/0012-v1.5.0-to-v1.5.1.md)–[_change_log/0015](../_change_log/0015-v1.6.0-to-v1.6.1.md)。
- **v1.6.1 → v1.8.0**：chord 授权换代 ticks、协议 v4、`defineDocument`、cached tables 与 ordered members；durable `FileSystem.flushDir`、SQLite schema v3（纯文本索引）、`@earendil-works/pi-images`；`apps/p4` 出现并接管 target API。见 [_change_log/0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)、[0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)。
- **v1.8.0 → v1.10.0**：`apps/p3`/`p3-mac`/`p3-windows` 删除、`p4-mac`/`p4-windows` 新增；`apps/p4/docs/` 重组（`How we work`、17 篇文档 + 5 份 recipe 插件、260 条决策）；chord `chord.plugins` 文件夹布局、link 协议 v5、`Brand`、ESM lazy 页面 bundle、`AppApi.files`；durable `StoreStorage`、`openFileSearch`、`pi.tool` v5 与 pending namespaces；`pi-env` 迁至 OS 标准平台路径并补 `pi-env agent`（后量子 TLS）与 `keptPty`。见 [_change_log/0018](../_change_log/0018-v1.8.0-to-v1.9.0.md)、[0019](../_change_log/0019-v1.9.0-to-v1.9.1.md)、[0020](../_change_log/0020-v1.9.1-to-v1.10.0.md)。
<!-- /archive -->

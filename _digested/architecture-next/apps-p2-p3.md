# apps 层入口重定向（原 `apps-p2-p3.md`）

> 本页保留旧文件名以维持历史入站链接可用。`apps/` 层的现行架构消化已拆分为两篇独立文档，请直接前往阅读：

| 目标文档 | 覆盖范围 | 角色定性 |
|---|---|---|
| **[`./apps-p4.md`](./apps-p4.md)** | `apps/p4`、`apps/p4-mac`、`apps/p4-windows` | **现役旗舰产品线（target API）**：最小 restart-only base + Things 权限与内存 World + 31 个内置 Chord 插件 + Elanor Web UI + SwiftUI/WinUI 3 双原生壳 + Agent 工程化文档与门禁体系 |
| **[`./apps-p2-legacy.md`](./apps-p2-legacy.md)** | `apps/p2`、`apps/p2-mac`（及历史退役记录） | **将被替换的原型与 Spike**：48 插件自托管 Web + 沙箱 TUI（Node `>=26.5.1`）+ 语音代理 + AppKit 菜单栏壳与 nightly 构建 |

## 当前 `apps/` 目录构成与端口速查

- 仓库现存 **5** 个应用目录：`apps/p4`、`apps/p4-mac`、`apps/p4-windows`、`apps/p2`、`apps/p2-mac`。
- 它们均为 `private` 应用，不计入 12 个 `packages/*` 包（11 个公开发布）；与 `apps/` 相关的根 `AGENTS.md` 入口现有 3 节：`Writing p2 plugin code`、`Working on p4`、`Building p2's web UI`。
- 平台边界：`apps/p4` 本地 server 仅支持 POSIX（Windows 本地命令通道等待 ERNDL-1059），`apps/p4-windows` 当前以远程 Pi 优先并借 `apps/p4/plugins/host-bridge/spec/fixture/` 共享 stand-in 页面开发。

| 产品线 | 默认端口 | 默认数据目录 | 独立检查入口 |
|---|---|---|---|
| `apps/p4`（旗舰） | `8799` | 平台分目录（见 `p4 paths`，对齐 `packages/env/docs/paths.md`） | `cd apps/p4 && npm run check` |
| `apps/p2`（原型） | `8788` | `~/.pi/p2`（`P2_DATA_DIR` 覆盖） | `cd apps/p2 && npm run check`（`.husky/pre-commit` 自动联动） |

<!-- archive -->
## 版本史（拆分与退役说明）

- 本页原名 `apps-p2-p3.md`，创建于 v1.6.1 同期，最初合并记录 `apps/p2`、`apps/p3` 与 `apps/p2-mac`，v1.8.0 时又扩写并入刚起步的 `apps/p4`（当时仅 668 个 `.ts/.tsx` 文件）及 `apps/p3-mac` / `apps/p3-windows`。
- v1.9.0 发生结构性收口：`apps/p3` 在 `14a5a08fe` 删除，`apps/p3-mac`（`6fbf28e5a`）与 `apps/p3-windows`（`d9e6d5421`）迁为 `apps/p4-mac` 与 `apps/p4-windows`，`.github/workflows/p2-cloud-bundle.yml` 在 `700b8a2f8` 删除，根 `AGENTS.md` 的 `Working on p3` 节同步移除；`apps/p4` 在 v1.9.0–v1.10.0 成长为 2,174 个 `.ts/.tsx` 文件的独立旗舰产品线。
- 因此自本轮起，将原单页拆分为 [`./apps-p4.md`](./apps-p4.md) 与 [`./apps-p2-legacy.md`](./apps-p2-legacy.md)，本页仅作兼容重定向存根。完整历史轨迹已移至上述两页的 `## 版本史`。
<!-- /archive -->

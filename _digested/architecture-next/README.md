# architecture-next：新架构层（chord / durable / apps）

> **基线 v1.10.0（`23b38e60d`）**。本目录现有**三页 + 一份删除记录**：[`chord.md`](./chord.md)——chord **v2，唯一运行时**（v1.5.1 起 v1 已整体删除，`chord-v2.md` 已并入该页并删除；v1.7.0 slice 15、v1.8.0 ticks/cached tables/ordered 已补；**v1.9.0 插件布局/协议 v5/类型品牌、v1.9.1 页面 base bundle ES module、v1.10.0 host package 路径拒绝已补**）；[`durable-and-storage.md`](./durable-and-storage.md)——session 事实层 + 存储后端 + ExecutionEnv/codemode/images 契约层（含可挂起工具专节、v1.8.0 `flushDir`/纯文本索引/pi-images，**v1.9.0–v1.10.0 的 `openFileSearch`/`ToolRegistration.namespace`/pending namespaces/`pi.tool` v5**）；[`apps-p2-p3.md`](./apps-p2-p3.md)——`apps/` 层：p2（Pi Mobile，EXPERIMENTAL 原型）、p4（target API）、三套原生壳（**p3 三件套已在 v1.9.0 删除，新增 p4-mac / p4-windows**）；[`server-and-experimental-services.md`](./server-and-experimental-services.md)——v1.2.0 删除记录，仅存档。
>
> 状态定性（v1.10.0）：chord 与 durable 都是逐版本记 CHANGELOG 的公开发布包；chord 的 `/sync` 子路径自标 experimental，durable README 仍带 "Experimental" 横幅。**"双运行时并存"表述全文作废**——chord v1 在 v1.5.1 先移 `/old` 后删除，v2 是唯一运行时；旧页写的协议 4、placement `hostNamed`/`hostFamily`、cell/linger 等 v1 API 事实随之失效。变更史见 [_change_log/0012–0020](../_change_log/0018-v1.8.0-to-v1.9.0.md)。

## 一句话主线

**plugin → Chord v2 host runtime（contracts + objects + registries + link/HTTP/workers/surfaces）→ durable Harness（spec.md contracts，Memory/JSONL/SQLite/IndexedDB 四后端）→ 呈现层：coding-agent TUI（进程内直连）、p2 Web UI、p4（target API，server + 每 session worker + 插件）**。

> v1.2.0 曾把"server 只做路由"整段拿掉，presentation 与 Harness 回落同一进程；v1.5.1 起 chord v2 的 app kit（`startServer`/`startWorker`、sessions、facets）与 surfaces（web/tui）把多进程、多客户端形态**重建在 chord 上**——`apps/p2`、`apps/p3` 与 `apps/p4` 就是这条线的三个 app（见 [apps-p2-p3.md](./apps-p2-p3.md)）。

## 三个面

| 面 | 位置 | 角色 | 详见 |
|---|------|------|------|
| chord | `packages/chord` | 应用组合运行时（**v2，唯一**）：contracts/objects/registries、documents/derives/jobs、link/HTTP（默认拒绝）/workers（esbuild base 快照）/plugins（**v1.9.0 起插件是仓库里的文件夹 `chord.plugins`，按路径命名**）、surfaces（web+TUI）、store（live/named queries、lists、column sets、**cached tables**、**v1.9.0 类型品牌**）、admission（**ticks**）、**ordered members**、sync（experimental）、telemetry。link 协议 1→2→3→4（ticks）→**5**（v1.9.0）；`defineDocument`（原 `defineState`）。依赖 `pi-schema` + `pi-telemetry`；optional peers `esbuild`/`ws`/`react`。src 规模与 exports 明细见 [chord.md](./chord.md)。消费者：durable、env、apps/p2、apps/p4（pin 1.10.0）；**coding-agent 不依赖它** | [chord.md](./chord.md) |
| durable | `packages/durable` | session 事实层 + Harness 运行时：task graph（v1.4.0 `sleeping` → v1.6.0 **ToolPark/Signals/Gates**、hooks 可派生任务）、Memory/JSONL（1.5.1 起 `readOnly`）/SQLite（驱动在 chord，schema 3）/IndexedDB 四后端、ExecutionEnv 契约层（pi-env 上游，v1.8.0 `flushDir`，**v1.9.1 `openFileSearch`**）、codemode（journal 确定性重放，**v1.9.0 `api()`**）、images（1.6.0 `/images/fit`；1.8.0 **pi-images** 第二处理器）。`pi.tool` v4 / `pi.generation` v3（1.6.0 存储单向门）→ **`pi.tool` v5（v1.10.0，pending namespaces）**；1.6.1 全 API tagged-union | [durable-and-storage.md](./durable-and-storage.md) |
| apps | `apps/{p2,p4,p2-mac,p4-mac,p4-windows}` | 产品形态试验场：p2 = chord 插件式自托管 Web UI（**将被替换的原型**，仍每 release 大改）；p4 = **target API**（v1.8.0 新增，v1.9.0 起是唯一的 Pi Roam 系 app）；三套原生壳（p2-mac Swift spike、**p4-mac SwiftUI、p4-windows WinUI 3**）。**p3、p3-mac、p3-windows 已在 v1.9.0 删除**。**不计入 packages 计数** | [apps-p2-p3.md](./apps-p2-p3.md) |
| ~~server + experimental services~~ | ~~`packages/server` + `coding-agent/src/experimental/services/`~~ | **v1.2.0 整体删除**（`7472cd0`，−21,561 行）。原角色：server 只做路由与 fencing | [server-and-experimental-services.md](./server-and-experimental-services.md)（删除记录） |

## 为什么单开一个目录

1. **内容跨 3+ 包与 apps 层**，塞不进任何现有 per-package 条目；chord 是 standalone 包，按包归属会误导。
2. **CHANGELOG 记录完整**：chord（1.2.0 起）与 durable（1.0.1 起）都逐版本记录；仍无记录的仅剩历史遗留（`session-backends` 删除、durable 被重置的 0.87.0–0.99.2 段）。
3. **入口是设计文档**：chord 权威文本是 `docs/{design,decisions,slices}.md` **三份并读**（行数与章节数见 [chord.md](./chord.md)），另有 `plugin-authoring.md` 与 17 个专题目录；durable 权威文本是 `docs/spec.md`（normative），README 是 experimental usage guide。

## 怎么跑起来

- **coding-agent TUI**：根 README 的常规方式（durable 作为库被它消费，不是独立 CLI）。
- **p2**：根目录 `npm install --ignore-scripts` + `npm run hydrate:model-data`，然后 `cd apps/p2 && npm start`（详见 [apps-p2-p3.md](./apps-p2-p3.md)）。apps/p2 在根 check/测试之外，自带 `npm run check` / `npm test`。
- **p4**：`p4`（8799）是独立命令，需 Node 26.3.1+；启动方式见 `apps/p4/README.md`。`p3`（8789）已在 v1.9.0 删除。
- **durable / chord 作为库**：各自 README + spec/design；chord 的示例在 `test/examples/`（规模见 [chord.md](./chord.md)），durable 的 examples 含 38–46（可挂起工具）。

## 版本史（旧基线记录）

- **v1.0.3 → v1.2.0**：两次整块删除——experimental server 栈（`packages/{server,client,protocol}`，`7472cda0d`，161 文件 −21,561；`packages/` 13→11）与 chord 的 facet/service 运行时（`0104fef1e`，换成 chord2 typed host runtime）。彼时 chord 首次获得 CHANGELOG.md，durable 恢复逐版本记录。详见 [server-and-experimental-services.md](./server-and-experimental-services.md) 与 [_change_log/0009/0010](../_change_log/0009-v1.0.3-to-v1.2.0.md)。
- **v1.4.0 → v1.5.0**：chord 分化出 `./next`（v2 首次有 export）与 v1 并存；durable 重写存储提交契约（`Storage.commit(batches, ...)`、watch 窗口化）。见 [_change_log/0011](../_change_log/0011-v1.4.0-to-v1.5.0.md)。
- **v1.5.0 → v1.6.1**：chord v2 转正、v1 删除（0012）；durable 可挂起工具 + chord slice 14（0014）；tagged-union 扫荡（0015）；`apps/` 层出现并长成主战场。见 [_change_log/0012–0015](../_change_log/0012-v1.5.0-to-v1.5.1.md)。
- **v1.6.1 → v1.8.0**：chord slice 15（grantable/flags，协议 v2）→ ticks/协议 v4 + cached tables/ordered members + `defineDocument`（0016/0017）；durable `FileSystem.flushDir`、索引字符串存纯文本（SQLite schema 3）、pi-images 第二图像处理器；`apps/p4` 出现，p3 冻结并迁出指南；p3-mac / p3-windows 两套原生壳。见 [_change_log/0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)、[0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)。
- **v1.8.0 → v1.10.0**：p3 三件套删除、p4-mac / p4-windows 新增；p4 文档重组（`process.md` 重写、`chord-practices.md`/`kind-pattern.md`/`tutorial` 删除、新增 `developing.md` 等 10 项）；chord 插件布局（`chord.plugins`）、link 协议 v5、类型品牌、worker `runs` 变 `{ digest, dir }`、`clearStaleLock` 删除、页面 base bundle 改 ES module、host package 另一路径被拒、`AppApi.files`；durable `openFileSearch`、`ToolRegistration.namespace`、pending namespaces 与 `pi.tool` v5；CI test 矩阵 `os × name` 8 job、`scripts/test-suite.sh`、`test.sh` 参数化；`./images/fit` 预算 100→102。见 [_change_log/0018](../_change_log/0018-v1.8.0-to-v1.9.0.md)、[0019](../_change_log/0019-v1.9.0-to-v1.9.1.md)、[0020](../_change_log/0020-v1.9.1-to-v1.10.0.md)。

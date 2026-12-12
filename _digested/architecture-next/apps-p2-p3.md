# apps 层：p2、p4 与三套原生壳

> **本基线（v1.10.0）的构成**：`apps/p2`、`apps/p4`、`apps/p2-mac`、`apps/p4-mac`、`apps/p4-windows`。`apps/p3`、`apps/p3-mac`、`apps/p3-windows` 已在 **v1.9.0 删除**；本页的 p3 段落保留为历史记录。`apps/p4/docs/` 在 v1.9.0 重组：`process.md` 由 `Doing a package` 重写为 `How we work`，`chord-practices.md`、`kind-pattern.md`、`tutorial/` 删除，新增 `apps.md`、`base.md`、`data.md`、`developing.md`、`harness.md`、`page.md`、`plugins.md`、`recipes/`、`sessions.md`、`things.md`。AGENTS.md 现在只有三节涉及 apps：p2 插件代码、p2 Web UI、p4（按 `apps/p4/docs/README.md` 给出的 reading path 读）。

> `apps/` 目录 **v1.5.1 首次出现**（`apps/p2` + `apps/p3`），v1.6.0 加入 `apps/p2-mac`，**v1.8.0 加入 `apps/p3-mac`、`apps/p3-windows` 与 `apps/p4`**。根 `package.json` 的 workspaces 含 `apps/*`，但它们**不计入 `_digested` 的"包数"**（12 个 `packages/*` 是 npm 发布面；apps 是 private 应用）。AGENTS.md 有四节涉及它们：p2 插件代码（先读 `apps/p2/docs/plugin-practices.md`）、p2 Web UI（加载 `.pi/skills/p2-ui.md`）、p4（先读 `apps/p4/docs/README.md` 再按序读它列的指南）、p3（先读 `apps/p3/docs/README.md`；p3 的指南在 v1.8.0 已随 target API 迁到 `apps/p4/docs/`）。

## p2：Pi Durable UI（自托管，EXPERIMENTAL 原型）

`apps/p2/README.md` 顶部 WARNING 原文定性：**prototype，"It will be gone soon"，数据格式与 API 无通知即变**。它是"独立 Chord 插件拼成的自托管 Pi Durable UI"：

- **权限模型**：owner 在 server 与 workers 上有完整 agent + shell 控制权——**没有服务端文件系统隔离**；访客下载的 TUI facet 在访客自己机器上的锁定 worker 里跑（chord `startTerminal` 的沙箱：无 fs/terminal/process/network/SQLite）。
- **跑起来**：`npm install --ignore-scripts` → `npm run hydrate:model-data` → `cd apps/p2 && npm start`；打开 `http://127.0.0.1:8788`，粘贴启动打印的 sign-in token。`PORT` 换端口，`P2_DATA_DIR` 换数据目录（默认 `~/.pi/p2`），`P2_FAKE=1` 用 fake provider 演示。
- **结构**（916 个 `.ts/.tsx`）：`plugins/`（独立插件）、`src/hosts/server.ts`（宿主）、`src/web`（UI）、`voice-server/`、`test/`、`third-party/`。
- **测试约定**（AGENTS.md Commands 节）：apps/p2 **在根 check 与根测试之外**；改动后跑 `cd apps/p2 && npm run check`，套件 `cd apps/p2 && npm test`（TUI 测试要 Node 26，浏览器测试要 `CHROMIUM_BIN`）。
- **CI**：`p2-mac-nightly.yml`（v1.6.0 新增）；`p2-cloud-bundle.yml`（v1.5.1 新增）已在 **v1.9.0 删除**，同区间新增 `p4-mac.yml`。
- **workflow 模式**（`docs/workflows.md`）：code mode 脚本用 `tools.agent` 编排一次性 agent——fan-out + 对抗验证、draft + judge、fix until check passes、search until nothing new。

**每个 release 都在改**：落地时 884 文件 +163k（v1.5.1）；v1.5.2 +7.5k/−446；v1.6.0 +44k/−9.4k；v1.6.1 +3.6k/−1.2k；v1.7.0 +7.1k/−6.1k（Radius 短时效分享邀请、迁出 chord variants）；v1.8.0 +6.5k/−2.9k（随 chord ticks 迁移、machines 走 `pi-env agent`）。引用 p2 实现细节必须带版本；研究 chord v2 的"真实用法"时它只作参考实现。

## p3：Pi Roam（方向，"one Pi per person"，v1.8.0 起冻结，**v1.9.0 已删除**）

> 本节是历史记录：`apps/p3`、`apps/p3-mac`、`apps/p3-windows` 在 v1.9.0 整体删除，p4 是唯一的 Pi Roam 系 app。

`apps/p3/docs/README.md` 定性：**人自己机器上的 server、每 session 一个 worker 进程、其余全是插件**，构建于 chord（v2）+ durable。**v1.8.0 起 p3 冻结**（只在 chord 变更需要迁移时动），target API 与全部指南迁到 `apps/p4/docs/`：

- `apps/p3/docs/` 只剩参考材料：`decisions.md`（Mario 截至分包的决策，后条胜前条）、`slices/`（分包前 **28** 个 slice 的 brief；slice 1 base-and-sessions 与 slice 26 release 有带真实代码的 walkthrough）、`base.md`（p3 base 与内置插件给每个插件的东西）、`things-open.md`（2026-11-24 的未决项）、`next.md`（skeleton 分支的开放工作）、`triagent.md`（提案，未实现）、`archive/`（旧设计，不作构建参考）。
- **结构**（568 个 `.ts`）：`plugins/`（`control`、`runner`、`sessions`（model plugin）、`sign-in` 等）、`src/api/v1/`（插件 import 的 `@earendil-works/p3/v1`、`/v1/server`、`/v1/worker` 三个出口）、`src/`（`bin.ts` 即 `p3` 命令、`server.ts`、`worker.ts`、`supervisor.ts`、数据目录 `files.ts`/`pi.ts`/`records.ts`）、`test/`（自带 harness `support.ts`/`until.ts` 与测试插件根）、`bench/`。
- **默认端口 8789**（p2 占 8788；`apps/p3/src/files.ts` 的 `DEFAULT_PORT`）。

**体量轨迹**：v1.5.1 落地 32 文件 +21k（骨架与文档）；v1.6.0 +38k/181 文件（主体）；v1.6.1 +4.2k；v1.7.0 +76.7k/−10.4k（**最大单轮**：`old/` 整树删除、terminals 改为本机终端 + libghostty-vt 渲染、SignIns 表化 v2、backup 状态面、canvas kind pattern，并新增 base/kind-pattern/next/things-open/triagent 五份文档）；v1.8.0 +38k/−2.9k（随 chord 迁移）。

## p4：target API（v1.8.0 新增，p3 base 的逐字拷贝起步）

`apps/p4/README.md` 定性：**"One Pi per person"——机器上的 server、每 session 一个 worker，构建在 Chord + Durable 上**；它是 `docs/target-api.md` 的干净实现。默认端口 **8799**（p3 的 8789 已随 p3 在 v1.9.0 删除），数据目录 `~/.pi/p4/<name>`（默认 Pi 名 `default`），命令 `p4`。Node 26.3.1+；页面需要支持 Navigation API 的浏览器（Chrome 102、Safari 26.2、Firefox 147+）。

- **结构**（668 个 `.ts/.tsx`）：`src/`（base：server、session workers、`p4` 命令、插件 import 的 API）、`plugins/`（`runner`、`control`、`things`（kinds、things store 与访问索引、workspace family、people/groups、页面组件与 host、view order）、`notes`、`environments`（machine 接口、This device、machine rule/picker）、`sign-in`（token 登录，不用 cookie，owner link）、`harness`、`layout`（pane grid）、`chrome`（页面框架）、`providers`）、`bench/`、`test/`、`docs/`。
- **命令**：`p4`（后台启动 server 并打印端口/owner link）、`p4 server`、`p4 status`、`p4 stop`、`p4 restart`、`p4 apply`（构建改动过的插件并 rollout，报 base 文件改动 = "restart needed"）、`p4 list`。
- **来源**：`614cf8d33` 把 p3 的 base/runner/control、测试 harness、skeleton bench 与 release 脚本逐字拷成 p4（"so the next commits show every change against p3"），`6015d6bc4` 改名（包 `@earendil-works/p4`、命令 `p4`、`~/.pi/p4`、`~/p4-work`、`/_p4`、`P4_*`、端口 8799）。
- **文档**：`apps/p4/docs/` 是指南中心。本基线的构成是 `README.md`（按角色给 reading path）、`process.md`（How we work）、`developing.md`、`plugins.md`、`page.md`、`harness.md`、`data.md`、`base.md`、`things.md`、`sessions.md`、`apps.md`、`target-api.md`、`things-decisions.md`（记到第 247 条）、`recipes.md` + `recipes/`、`testing.md`、`performance.md`、`names.md`。`chord-practices.md`、`kind-pattern.md`、`tutorial/` 已在 v1.9.0 删除。

## 三套原生壳

| app | 宿主 | 技术 | 状态 |
|---|---|---|---|
| `apps/p2-mac`（v1.6.0，spike） | p2 | AppKit + WKWebView，macOS 14+ | 菜单栏项找/起本地 p2 server；窗口以本地 owner 身份自动登录 |
| `apps/p4-mac`（v1.9.0） | p4 | SwiftUI + WebKit，macOS 26+，Apple Silicon only | 每个窗口一个本机 p4 页面，各自 owner 登录与独立 website data store；打包 p4-mac 时 pin pi-env daemon 版本 |
| `apps/p4-windows`（v1.9.0） | p4 | C# / WinUI 3（Windows App SDK 2.7）+ WebView2，Windows 11 x64/ARM64，Native AOT | 远程 Pi 优先；仍在持续实现 |

`p3-mac` 与 `p3-windows`（v1.8.0）随 p3 一起在 v1.9.0 删除；本基线三套壳挂的是 **p2 与 p4**。

## 它们之间的关系（不要误解）

- **p4 是 target API**——p3 在 v1.9.0 删除后，它是唯一的 Pi Roam 系 app；p4 的起点是 p3 base 的逐字拷贝，所以阅读差异要按 commit 比，不要按目录猜。
- **p2 是将被替换的原型**，但每个 release 仍在大量重写，"快死了所以不用看"是错的；chord v2 的插件式 Web UI 形态看 p2。
- 三者都在 chord v2 app kit（`startServer`/`startWorker`/sessions/facets）上构建；apps 与 `packages/*` 的边界：前者是应用，后者是库。
- 端口/数据目录固定分开：p2 `8788`/`~/.pi/p2`，p4 `8799`/`~/.pi/p4/<name>`（p3 的 `8789` 已随 p3 删除）。

## 锚点

- `apps/p2/README.md`（EXPERIMENTAL WARNING + Run）、`apps/p2/DEV.md`、`apps/p2/docs/p2-notes.md`、`docs/workflows.md`、`docs/plugin-practices.md`
- `apps/p3/docs/README.md`（p3 冻结与指南迁移声明）、`docs/{decisions,slices/,base.md,things-open.md,next.md,triagent.md,archive/}`、`bench/`
- `apps/p4/README.md`（target API 与命令）、`apps/p4/docs/README.md`（阅读顺序与参考工件）、`plugins/`、`bench/`
- `apps/p2-mac/README.md`（spike）、`apps/p3-mac/README.md`（SwiftUI 壳）、`apps/p3-windows/README.md`（WinUI 3 壳）
- `.pi/skills/p2-ui.md`；`.github/workflows/{p2-cloud-bundle,p2-mac-nightly}.yml`
- AGENTS.md 四节：Writing p2 plugin code / Building p2's web UI / Working on p4 / Working on p3 (Pi Roam) packages

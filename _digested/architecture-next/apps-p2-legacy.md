# apps/p2（原型）与 apps/p2-mac（Spike）

在仓里看到 `apps/p2`（1,153 文件、48 插件）和 `apps/p2-mac`，很容易误以为它是和 `apps/roam` 并列维护的另一条产品线。实际上它的 README 顶部直接写着 **"p2 is a prototype. It will be gone soon."**——数据格式与 API 随时破坏性变更，真正的继任主力已经收敛到 `apps/roam` 家族，而中间代的 `apps/p3` 三件套已经删除或更名迁移。

![应用层演进：p2 原型 → p3 退役 → Pi Roam 旗舰家族](figures/p2-vs-p4-evolution.svg)

先记住三条判断：

- **禁止在 `apps/p2` 上建立新依赖**：研究新架构、插件范本与原生桌面壳直接读 [`./apps-roam.md`](./apps-roam.md)；`p2` 仍在仓内只是过渡期尚未彻底清退。
- **`p2` 仍有三项值得参考的历史资产**：`--permission` 沙箱 TUI（强依赖 Node `>=26.5.1`）、独立 Python 语音代理模式，以及总结自审查经验的 `apps/p2/docs/plugin-practices.md`。
- **`apps/p2` 在根 check / test 之外（且 `.husky/pre-commit` 已移除 `apps/p2` 自动触发块）**：改动 `apps/p2` 时需手动执行 `cd apps/p2 && npm run check`；`p2-mac-nightly.yml` 仍保留作为独立 nightly 流水线。

---

## 深水区：`apps/p2` 原型结构、`apps/p2-mac` 与历史退役记录

`apps/p2` 与 `apps/p2-mac` 是面向替换的实验原型线。`apps/p2/README.md` 顶部警告明确声明：**"p2 is a prototype. It will be gone soon."**——不受支持、数据格式与 API 随时破坏性变更、禁止在其上构建依赖。新架构目标与主力实现已完全转入 [`./apps-roam.md`](./apps-roam.md)，但在研究 Chord v2 多宿主 Web + 沙箱 TUI 插件组合、语音代理与早期工程实践时，`apps/p2` 仍具参考价值。

## 1. `apps/p2`：自托管 Pi Durable UI 原型

### 定位与规模

- **体量**：**1,153** 个跟踪文件，**918** 个 `.ts/.tsx`，**48** 个插件目录（`apps/p2/plugins/`；其 `apps/p2/plugins/package.json` 通过 `"chord": { "plugins": ["*", "!quiet-tools"] }` 声明为单一 Chord 仓库，其中 `quiet-tools` 仅含 terminal facet 由 p2 自行打包）。
- **端口与目录**：默认监听 loopback `127.0.0.1:8788`（`PORT` 覆盖），数据目录默认 `~/.pi/p2`（`P2_DATA_DIR` 覆盖）；`P2_FAKE=1` 启用假模型但工具仍操作真实文件。
- **权限与鉴权模型**：
  - Server 与 session worker 上 owner 拥有完整 Agent + Shell 权限（**无服务端文件系统隔离**）。
  - 本机鉴权以私有 `0700` 数据目录内的 `owner-key`（`0600`）为根：浏览器凭启动打印的 10 分钟一次性 token 或 `npm run owner-link` 换取 30 天签名 `HttpOnly` Cookie（`access: "local"` vs 远端 `"device"`）；TUI 与本机脚本用 `owner-key` 做 HMAC 挑战-响应免粘贴登录；反向代理场景要求保留公网 `Host`、设置 `P2_ALLOWED_HOSTS` 并覆写常量标记头 `X-P2-Proxy-Secret`（不作认证凭证，仅阻止代理流量冒充本机）。
  - 另支持 Radius 中继访问与 Discord 机器人接入沙箱会话。

### 三类交互界面与运行时要求

| 界面 / 能力 | 运行时要求 | 架构要点 |
|---|---|---|
| **Web UI**（`apps/p2/src/web/`） | Server 需 Node `>=22.19.0`；本地 `@` 文件补全依赖先编译 Rust `pi-env` 守护进程（`npm --prefix packages/env run build:daemon`） | 基于 Elanor React 19 + Chord Web surface；侧边栏支持内置 rollup、项目分组、拖拽排序及由 Familiar 编写并自动增量刷新的代码 rollup（`sidebar_rollups`）；支持 `detail` 1–4 级折叠、可选 SQLite 遥测（`telemetry.sqlite`）与 `cacheWarming` |
| **沙箱 TUI**（`apps/p2/src/hosts/tui.ts`） | **强制 Node `>=26.5.1`**（服务端仍兼容 22.19+） | 访客端 launcher 从服务端拉取认证后的 `/__p2_tui` 清单与内容哈希单文件 ESM bundle（绝不读访客本地插件）。Launcher 独享终端 I/O、WebSocket 与 Cookie；下载代码跑在 `execArgv: ["--permission"]`、`env: {}` 的 `Worker` 中，受信任引导脚本 `tui-bootstrap.mjs` 在 `import()` 前主动丢弃 `fs.read`/`fs.write`/`worker`/`net`/`child`/`addon`/`wasi`/`inspector` 权限并关闭 `fs`/`fs-promises` 门面与 `parentPort`。全部终端输出经 64 KiB/帧白名单转义过滤器（剥离 OSC/DCS/kitty 图形等），剪贴板/打开链接/外置编辑器须经 launcher 显式用户授权；watchdog 每 100 ms 采样 RSS（512 MiB 上限）与 ArrayBuffers（128 MiB 上限），DoS 风险由 owner 接受 |
| **语音模式**（`apps/p2/voice-server/`） | 独立 Python CPU 语音服务（Docker 部署） | 仅当 `<P2_DATA_DIR>/voice.json` 配置服务地址与 token 时在 composer 显示麦克风按钮，由 p2 server 代理 `/voice/listen`（WebSocket）与 `/voice/speak`（不向浏览器暴露 token）。STT 采用 Silero VAD（750 ms preroll）+ Parakeet TDT 0.6B v3；TTS 支持 Supertonic 3（默认）、Kokoro 与 Kyutai Pocket TTS（~80 ms 级流式 PCM） |

### 独立工程门禁与文档资产

- **独立于根检查与根测试**：`apps/p2` 拥有自己的 `apps/p2/biome.json`、`apps/p2/tsconfig.json`（TypeScript 5.9、自定义 `@p2/app/v1*` 与全量 workspace 源码 paths 映射）及 `apps/p2/package.json` 脚本。根 `.husky/pre-commit` 钩子已移除原先的 `apps/p2` 自动触发块（仅运行 `check-lockfile-commit.mjs` 与 `npm run check`，后者覆盖 `packages/*` + `apps/roam`）；修改 `apps/p2` 需按 `AGENTS.md` 手动运行 `cd apps/p2 && npm run check` 与 `cd apps/p2 && npm test`（TUI 测试需 Node 26，浏览器测试需 `CHROMIUM_BIN`）。
- **文档资产（`apps/p2/docs/`）**：共 **70** 个跟踪文件（含 **66** 篇 `.md` + 4 个 HTML/TS 辅助原型文件），其中两类具有持续架构参考价值：
  - `apps/p2/docs/plugin-practices.md`（根 `AGENTS.md` `Writing p2 plugin code` 节指定必读）：总结自 p2 审查的 Chord 插件铁律——事实归属单一权威（Server 管约束、Worker 管内容、Person 管个人视图）、Worker 上报仅限自有字段、单库单写者（离线变更走 Server 端 `PendingEdits` 由 Worker 跟随应用）、禁止在写路径里分支判断“Worker 是否在线”、移交 Chord 的值不可变。
  - `apps/p2/docs/p3-reviews/`（28 项文件/目录）、`apps/p2/docs/workflows.md`（`tools.agent` 编排模式：fan-out 对抗校验、draft+judge、修到检查通过）、`apps/p2/docs/p2-notes.md` 与 `.pi/skills/p2-ui.md`（根 `AGENTS.md` `Building p2's web UI` 节指定技能）。

---

## 2. `apps/p2-mac`：AppKit 原生壳 Spike 与 Nightly 构建

`apps/p2-mac`（38 个跟踪文件，约 3.6k 行 Swift/脚本）是针对 p2 的原生 macOS 验证原型（SwiftPM 构建，**AppKit + `WKWebView`**，macOS 14+，SwiftPM 仅依赖 Sparkle 2.10.1（见 `apps/p2-mac/Package.swift`；其 README 仍保留旧表述 "no dependencies"），无 Xcode UI 测试矩阵）：

- **双组件形态**：菜单栏项发现、接管或拉起本地 p2 server（通过 `/health` 探测，dev 模式下经 `<data>/dev.sock` 重启），并在独立 `WKWebsiteDataStore` 窗口内自动读取 `owner-key` 完成 `/owner/local/challenge` -> `/owner/local/claim` 免粘贴登录。
- **标题栏融合与多脑标签**：透明标题栏下嵌入 p2 的 52 px 顶栏（通过注入脚本探测可交互元素以实现空白区拖拽），登录 Radius 时以共享的 `<P2_DATA_DIR>/radius.json` 轮询 `/v1/pi/servers` 在原生标题栏渲染多 Pi 标签（Brain Tabs），并通过 `window.webkit.messageHandlers.piHost` 接管浅色/深色主题切换。
- **活跃 Nightly CI**：`.github/workflows/p2-mac-nightly.yml` 每日定时（UTC 03:00）及支持 `workflow_dispatch`，挑选 `main` 上最新通过 `ci.yml` 的提交，打包内置 Node + `apps/p2` 源码树与依赖的签名公证 DMG（升级前自动保留最多 3 份数据目录快照），通过 GitHub OIDC 发布至 `pkg.earendil.com` 的 `pi-mac` `nightly` 频道供 Sparkle 自动更新；正式 `apps/roam-mac` 发布已迁移到独立的 `pi-roam-mac-release.yml`。

## 锚点

- `apps/p2` 入口与配置：`apps/p2/README.md`、`apps/p2/DEV.md`、`apps/p2/package.json`、`apps/p2/plugins/package.json`、`apps/p2/biome.json`、`apps/p2/tsconfig.json`
- `apps/p2` 关键文档与源码：`apps/p2/docs/plugin-practices.md`、`apps/p2/docs/p2-notes.md`、`apps/p2/docs/workflows.md`、`apps/p2/docs/p3-reviews/`、`apps/p2/src/hosts/server.ts`、`apps/p2/src/hosts/tui.ts`、`apps/p2/voice-server/server.py`
- `apps/p2-mac` 与门禁：`apps/p2-mac/README.md`、`.github/workflows/p2-mac-nightly.yml`、`.husky/pre-commit`、`.pi/skills/p2-ui.md`
- 根级规则：`AGENTS.md`（`Writing p2 plugin code`、`Building p2's web UI`、`Commands` 节）

<!-- archive -->
## 版本史（含 apps/p3 三件套退役记录）

- **v1.5.1**：`apps/` 目录首次进入仓库，同时落地 `apps/p2`（884 文件 +163k 行，自托管 Chord Web UI 原型，配 `.github/workflows/p2-cloud-bundle.yml`）与 `apps/p3`（Pi Roam 方向骨架，32 文件 +21k 行，默认端口 `8789`）。
- **v1.6.0 – v1.7.0**：v1.6.0 新增 `apps/p2-mac`（AppKit spike）与 `.github/workflows/p2-mac-nightly.yml`；`apps/p3` 持续扩充（v1.7.0 单轮 +76.7k/−10.4k，含本机终端 + libghostty-vt 渲染与 28 个 slice 规范），`apps/p2` 同步引入 Radius 短时效分享与退出 chord variants。
- **v1.8.0**：新增 `apps/p3-mac`（SwiftUI 壳）、`apps/p3-windows`（WinUI 3 壳）以及由 `apps/p3` base 逐字拷贝起步的 `apps/p4`（`614cf8d33` / `6015d6bc4`）。自此 `apps/p3` 冻结，仅保留历史参考材料，目标 API 与全部开发指南迁往 `apps/p4/docs/`。`apps/p2` 同步完成 Chord ticks 迁移与 `pi-env` 集成。
- **v1.9.0（p3 清理与迁移）**：
  - `apps/p3` 本体在 `14a5a08fe`（*feat: remove apps/p3 (Pi Roam)*）整体删除（原端口 `8789`、568 个 `.ts` 文件、`@earendil-works/p3/v1*` 出口及根 `AGENTS.md` 中的 `Working on p3` 节一并消失）。
  - `apps/p3-mac` 在 `6fbf28e5a` 迁移并更名为 `apps/p4-mac`；`apps/p3-windows` 在 `d9e6d5421` 迁移并更名为 `apps/p4-windows`。
  - `.github/workflows/p2-cloud-bundle.yml` 在 `700b8a2f8`（*chore(p2): remove the p2 cloud bundle workflow*）删除，同阶段新增 `.github/workflows/p4-mac.yml`。
- **v1.9.1 – v1.11.0**：`apps/p2` 保持过渡原型定位（1,153 文件 / 48 插件），`.husky/pre-commit` 在 v1.11.0 删除了 `apps/p2` 自动触发块（保留手动 `cd apps/p2 && npm run check` 与 `p2-mac-nightly.yml`）；主力产品全面演进并更名发布为 [`./apps-roam.md`](./apps-roam.md)。详见 [`../_change_log/0012-v1.5.0-to-v1.5.1.md`](../_change_log/0012-v1.5.0-to-v1.5.1.md) 至 [`0021`](../_change_log/0021-v1.10.0-to-v1.11.0.md)。
<!-- /archive -->

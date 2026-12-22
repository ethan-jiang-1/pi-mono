# 答案：Pi 静态层几乎没有"画地图"——它把地图委托给了运行时

## 先说你一定会碰到的困惑

翻开 `pi-mono` 仓库根目录，你找不到 `docs/`、找不到 `architecture.md`，也没有 `CLAUDE.md` 软链和文档链接检查门禁；更反直觉的是，根 `README.md` 的包表里甚至漏了将近一半的 `packages/`。

这不是维护疏漏，而是 Pi 在静态层的刻意取舍：**它放弃在仓库根画全量静态地图，只确保面向用户的文档随 npm 包分发，再把“怎么找到正确文档”整体委托给运行时。**

![静态总地图 vs Pi 极轻静态层与运行时委托对比](figures/static-entry-vs-runtime-map.svg)

## 核心判断与边界

- **根 `AGENTS.md` 是厚规则而非导航页表**：Pi 没有像 DSH 那样在静态层把仓库地图画全（薄内核页表 + tier taxonomy + 字数预算 + 文档链接门禁）；根 `AGENTS.md` 共 170 行 / 2,935 词 / 15 节，只放常驻规则和少数复杂子项目（`apps/p2`、`apps/roam`）的局部入口指针，仓库根部无 `docs/`、`architecture.md` 或 `CLAUDE.md`。
- **唯一显眼的静态硬设计是文档随包分发**：`packages/coding-agent/package.json` 的 `files` 显式纳入 `docs`（43 篇）、`examples`、`schemas`，让没有克隆源码的用户在安装后依然能通过运行时 `<docs>` 地图读取本机文档（见 [`05_root_entry_doc_navigation`](../05_root_entry_doc_navigation/answer.md)）。
- **无文档门禁必然带来地图漂移**：`npm run check` 的 14 步并行门禁（`scripts/check.mjs`，10 步根检查 + 4 步 `apps/roam` 检查）全部覆盖代码与打包，不含文档链接或目录覆盖检查；实证是仓库有 12 个 `packages/` + 5 个 `apps/`，根 `README.md` 的 `## Packages` 只列了 7 个核心包。
- **什么时候会重新引入显式阅读路径**：当子项目复杂度突破单人记忆阈值（如 `apps/roam/docs/README.md`），Pi 仍会在局部采用“薄指针 + 强制阅读路径”。

> 下面是根入口逐项分工表、与 DSH 静态层的逐维对照、12 包 vs 7 包漂移清单与可迁移判断。

---

## 深水区：根入口分工、缺失清单与漂移实证

## 一、根入口的分工（Pi 静态层）

| 文件 / 目录 | 读者 | 职责 | 不做什么 |
|---|---|---|---|
| `README.md`（210 行） | 人（首次用户与贡献者） | 产品定位、安装（installer / npm / Nix）、`## Packages` 核心包表、权限与容器化、开发命令、本地联调、供应链加固、OSS 会话分享 | 不承载 agent 规则；**没有**"README 对人 / AGENTS 对模型"的分流声明（`## Contributing` 直接写 `AGENTS.md` *"for both humans and agents"*） |
| `AGENTS.md`（170 行 / 2,935 词 / 15 节） | coding agent 与人类贡献者 | 常驻规则清单：Conversational Style、Code Quality、Chord v2 Code Style、Reviews、Commands、Dependency and Install Security、Git、Issues and PRs、p2 / Pi Roam 专项入口指针、Changelog、Releasing、User Override | **不写仓库总布局地图**、不写全局架构总模型、不写教程 |
| `CONTRIBUTING.md`（102 行） | 贡献者 | Philosophy（*"pi's core is minimal"*）、The One Rule（*"You must understand your code"*）、Contribution Gate（auto-close / `lgtmi` / `lgtm`）、Issue Quality Bar、PR 检查命令 | 不承载日常 coding agent 工作细则 |
| `SECURITY.md` | 人 | 安全漏洞披露流程 | — |
| 无根 `docs/` | — | Pi CLI 与 SDK 文档集中在 `packages/coding-agent/docs/`（43 篇 `.md`），另有子系统自管文档（如 `packages/chord/docs/`、`apps/p2/docs/`、`apps/roam/docs/`） | 没有根级 `architecture.md` |
| 无根 `CLAUDE.md` | — | git 树内不含根 `CLAUDE.md`，且 `.claude/` 已列入 `.gitignore`（不纳入仓库追踪） | 不像 DSH 用 `CLAUDE.md` symlink 指向 `AGENTS.md` |
| package `README.md` | 使用或修改单包的人与 agent | 教程式 **API 参考**（例如 `packages/agent/README.md` 共 571 行：Quick Start / Core Concepts / Event Flow / Agent Options / Agent State / Methods / Steering & Follow-up / Tools / Low-Level API） | 不是短"契约卡"，而是面向嵌入方的完整用法参考 |

**局部例外值得注意**：虽然仓库根部整体不画总地图，但 `AGENTS.md` 内部已经对少数复杂子项目采用"**薄指针 + 强制阅读路径**"模式——例如 `## Working on Pi Roam` 要求先通读 `apps/roam/docs/README.md` 再按角色顺序阅读，`## Writing p2 plugin code` 指向 `apps/p2/docs/plugin-practices.md`。这说明 Pi 只在真正容易踩坑的子系统按需补局部入口，而不在根层维持全局静态地图。

---

## 二、静态层的"缺失清单"与直接后果

Pi 静态层刻意**不做**的，恰好是 DSH 静态文档体系的核心：

| DSH 静态层 | Pi 静态层 |
|---|---|
| 根 `AGENTS.md` = 薄内核页表（总模型 + 仓库布局 + 命令 + 链接 home） | 根 `AGENTS.md` = 170 行 / 2,935 词 / 15 节厚规则，无仓库布局节、无核心理念总模型（core-minimal 在 `CONTRIBUTING.md`） |
| 根 `docs/architecture.md` 统一架构地图 | 无；架构与用法文档分散在 `packages/coding-agent/docs/`（43 篇）及各子包/子应用目录 |
| 显式 tier taxonomy（一个事实一个家） | 无全局文档层级规范 |
| 常驻层字数预算与压缩纪律 | 无字数预算，规则按演进持续追加 |
| `verify-md-links` / `verify-doc-budgets` 文档机器门禁 | 无。`npm run check` 的 14 步并行门禁（10 步根检查 + 4 步 `apps/roam` 检查）覆盖格式与 lint、模型类型比较检查、依赖版本锁定、运行时依赖检查、TS 相对导入、入口文件数预算（entry graphs）、install lock、双 `tsc --noEmit`、browser smoke 及 roam biome/tsc/machine paths/mutation paths，全都是**代码与打包门禁**，不含文档链接或目录完整性检查 |
| 根 `CLAUDE.md` symlink → `AGENTS.md` | 无根 `CLAUDE.md`（由运行时 `resource-loader.ts` 在加载上下文文件时同时兼容 `AGENTS.md` 与 `CLAUDE.md`） |

### 地图漂移的实证：`README.md` 的 `## Packages` 表

`packages/` 目录下共有 **12 个包**（11 个公开发布 + 1 个 private），另有 **5 个 `apps/` 应用目录**（`apps/p2`、`apps/p2-mac`、`apps/roam`、`apps/roam-mac`、`apps/roam-windows`）。但根 `README.md` 的 `## Packages` 表只列了其中 **7 个包**：

1. `@earendil-works/chord`（`packages/chord`）
2. `@earendil-works/pi-telemetry`（`packages/telemetry`）
3. `@earendil-works/pi-ai`（`packages/ai`）
4. `@earendil-works/pi-durable`（`packages/durable`）
5. `@earendil-works/pi-agent-core`（`packages/agent`）
6. `@earendil-works/pi-coding-agent`（`packages/coding-agent`）
7. `@earendil-works/pi-tui`（`packages/tui`）

表中**未列出其余 5 个包**：
- `packages/codemode`（`@earendil-works/pi-codemode`）
- `packages/mcp`（`@earendil-works/pi-mcp`）
- `packages/env`（`@earendil-works/pi-env`）
- `packages/schema`（`@earendil-works/pi-schema`）
- `packages/evals`（`@earendil-works/pi-evals`，private）

同时也未列出整个 `apps/` 层。没有静态文档覆盖门禁，根 `README.md` 展示的是维护者想突出呈现的核心面，而不是与仓库目录树强制同步的全量清单——这正是"静态层不承诺完整地图"的直接证据。

---

## 三、静态层唯一显眼的设计选择：文档随包分发

`packages/coding-agent/package.json` 的 `files` 字段显式包含：

```json
"files": ["dist", "docs", "examples", "schemas", "containerization.md", "CHANGELOG.md"]
```

这意味着 43 篇文档与 `examples/`、`schemas/` 并不活在仓库根目录，而是**打进 npm 包并跟随安装包与二进制构建分发**。这也是静态层为运行时铺的唯一一条硬路：用户通过 `npm install` 或独立安装器拿到 Pi 后，即便本地根本没有克隆 `pi-mono` 仓库，运行时系统提示词里的 `<docs>` 地图依然能指向本机随包存在的 `docs/*.md` 与 `examples/`（详见 [`05_root_entry_doc_navigation`](../05_root_entry_doc_navigation/answer.md)）。

至于根 `README.md` 本身，它只通过产品导语链到核心主题文档（`extensions.md`、`skills.md`、`prompt-templates.md`、`themes.md`、`packages.md`、`usage.md`、`cli.md`、`rpc.md`、`sdk.md`、`containerization.md`），并引导用户*"Ask Pi to build what you want, or install a package that does it your way"*，而把完整的自述导航留给运行时系统提示词。

---

## 四、可迁移的静态设计判断

1. **Library-first / CLI-first 的 harness，文档应随包走而非只留在 repo 根**：消费方安装的是发布包，不是 monorepo 源码；把 `docs/`、`examples/`、`schemas/` 纳入 `package.json` 的 `files`，才能同时服务人类用户与运行时的 agent 自述。
2. **package README 定位为完整 API 参考而非短契约**：`packages/agent/README.md` 用 571 行覆盖事件流、生命周期钩子、状态与低层 API，面向直接使用该包的开发者；与 DSH 式的短模块契约相比，可读性高但维护成本随 API 变动增长。
3. **不维护静态总地图的代价要看清**：少维护一份 `architecture.md` 和文档门禁确实省下了日常同步成本，但必然出现根入口包表滞后（12 个包只列 7 个、未列 `apps/`）以及根 `AGENTS.md` 只增不减的膨胀压力；子项目（如 `apps/roam/docs/README.md`）复杂度上升后仍不得不重新引入显式阅读路径。

---

## 引用

- `README.md`（210 行）：产品导语、`## Packages`（7 包表）、`## Contributing`（`AGENTS.md` "for both humans and agents"）
- `AGENTS.md`（170 行 / 2,935 词 / 15 节）：规则清单及 `apps/p2`、`apps/roam` 局部文档入口
- `CONTRIBUTING.md`（102 行）：Philosophy、The One Rule、Contribution Gate
- `packages/coding-agent/package.json`：`files`（`dist`、`docs`、`examples`、`schemas`、`containerization.md`、`CHANGELOG.md`）
- `packages/coding-agent/docs/`：43 篇 `.md` 文档
- `packages/agent/README.md`（571 行）：`@earendil-works/pi-agent-core` API 参考
- `scripts/`：14 步并行 `npm run check`（`scripts/check.mjs`）代码与打包门禁（无文档链接/预算检查）
- 运行时消费（另一半）：[`05_root_entry_doc_navigation`](../05_root_entry_doc_navigation/answer.md)

---

## 版本史

- **v0.85.1**：根 `README.md` 曾包含 *"you can also ask the agent to explain itself"* 一句，并在 `All Packages` 表中列出 6 个包（`chord` 刚补入）；`packages/coding-agent/docs/` 约 30+ 篇。
- **v1.0.0–v1.4.0**：`packages/coding-agent/docs/` 扩至 40+ 篇（补齐 `cli.md`、`codemode.md`、`mcp.md`、`virtual-models.md`、`how-pi-works.md` 等）；`packages/{protocol,client,server}` 删除，新增 `packages/durable`、`packages/env`、`packages/codemode`、`packages/mcp`、`packages/schema`。
- **v1.5.0–v1.10**：根 `README.md` 重写（删除旧 *"you can also ask the agent to explain itself"* 句，`## Packages` 表更新为 7 个核心包并补入 `pi-durable`）；`AGENTS.md` 收敛至 162 行 / 15 节（引入 `Chord v2 Code Style` 与原 `p4` 角色阅读路径）；`packages/coding-agent/docs/` 达 43 篇；`packages/agent/README.md` 随 `prepareRequest`/`finishTurn`/transcript system messages 等能力补齐至 571 行。
- **sync-0021（当前基线）**：原 `p4` 三件套正式更名为 `apps/roam` / `apps/roam-mac` / `apps/roam-windows`；`AGENTS.md` 更新为 170 行 / 2,935 词 / 15 节，`## Working on Pi Roam` 指向 `apps/roam/docs/README.md`；`npm run check` 重构为 14 步并行 `scripts/check.mjs`（纳入 `apps/roam` 4 步检查，仍无文档链接/覆盖门禁）。

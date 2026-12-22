# Monorepo 分类：`packages/` 的角色表

`packages/` 下有 **12** 个包（自 v1.5.0 起纳入 `schema`，此前 v1.4.0 为 11）。根 `README.md` 的包表列出其中 7 个，其余 5 个（codemode、mcp、evals、env、`schema`）存在于仓库但不进该表。`packages/schema`（`@earendil-works/pi-schema`）是**校验底座**：TypeBox 从校验器的位置退场，新代码推荐直接 `import { Type } from "typebox"`（已发布的 `@earendil-works/pi-ai` 不再重新导出 `Type`/`Static`/`TSchema`，仅在 Pi 扩展运行时内部兼容映射），运行时校验一律走 `pi-schema`。全部包共享同一版本号（lockstep，见 [03](../03-repo-harness/03-repo-skills.md)）。本页角色描述依据根 README 包表与各包 README 首部；对扩展作者的意义在文末。

## 七个 README 表列包

![Monorepo 12 包拓扑：README 七包表、五包隐藏面与宿主五包清单](./figures/monorepo-dependency-layers.svg)

| 包 | 角色 | 依据 |
|---|---|---|
| `@earendil-works/chord` | 跨进程应用对象运行时（27 个导出入口，含新增 `./files`：contracts、documents、store、links、热重载插件、HTTP、workers、web 与终端客户端）；依赖 `@earendil-works/pi-schema` 与 `@earendil-works/pi-telemetry` | `README.md`、`packages/chord/package.json` |
| `@earendil-works/pi-telemetry` | 厂商中立的 telemetry 合同：回调式 `TelemetryContext`/`TelemetrySpan`、参考适配器、类型化 schema | `README.md`、`packages/telemetry/README.md` |
| `@earendil-works/pi-ai` | 统一多 provider LLM API（OpenAI、Anthropic、Google 等），带认证解析、token/成本追踪与会话内移交 | `README.md`、`packages/ai/README.md` |
| `@earendil-works/pi-durable` | 持久会话、任务与文档运行时（27 个 `src/harness/` 文件）；实验性，版本间可不通知地变 API。进程中途死亡后重开存储即可续接 | `README.md`、`packages/durable/README.md`、`packages/durable/package.json` |
| `@earendil-works/pi-agent-core` | 带 tool 执行与事件流的有状态 agent 运行时，构建于 pi-ai 之上 | `README.md`、`packages/agent/README.md` |
| `@earendil-works/pi-coding-agent` | 交互式 coding agent CLI——用户实际安装的 Pi 本体；本卷引用的 `docs/`、扩展运行时与 skills/prompts 机制都在此包 | `README.md`、`packages/coding-agent/README.md` |
| `@earendil-works/pi-tui` | 极简终端 UI 库：差分渲染与同步输出，无闪烁交互 CLI | `README.md`、`packages/tui/README.md` |

[E100](../_evidence/render.md#e100)

依赖方向自下而上堆叠：ai 是 provider 抽象层；agent-core 在其上加 agent 循环；coding-agent 组装 CLI 与扩展运行时；tui 被 coding-agent 用于交互模式。**底座关系**：telemetry 与 schema 是跨包共用的横切层，chord 依赖二者；durable 依赖 chord（含 `chord/sqlite`）、ai、codemode、schema、telemetry，以及仓外发布的 `@earendil-works/pi-images`（`0.1.1`）。

[E101](../_evidence/render.md#e101)

## 五个不在 README 表里的包

依据各包 README 首部：

| 包 | 角色 | 状态 |
|---|---|---|
| `@earendil-works/pi-codemode` | 在 QuickJS（编译为 WebAssembly）里运行模型写的 JavaScript，唯一能力是调用注入的工具；coding-agent 内建 `codemode` 工具用它实现。无 Pi 依赖，可独立使用 | 发布包 |
| `@earendil-works/pi-mcp` | 小而独立的 MCP 客户端：传输中立核心、`StdioTransport` / `StreamableHttpTransport` / `PipeTransport` 传输，以及 `./testing` 的 `InMemoryTransport` 内存测试传输；依赖 `@earendil-works/pi-schema`（供 `./config-schema` 使用，其 `.` 根入口由 `scripts/check-entry-graphs.mjs` 禁止加载 `packages/schema/src/`），不依赖官方 MCP SDK | 发布包 |
| `@earendil-works/pi-env` | 面向 Pi Durable 的远程执行环境（v1.2.0 引入）：远端跑一个小 Rust daemon（stdin/stdout 上的分帧协议），本地通过 `Connection` 驱动 `RemoteExecutionEnv`；结果与远端本机的 `NodeExecutionEnv` 一致，只有错误文案可能不同。现另提供 `pi-env http`（`connectionFetch` / `openHttp`）与 Windows ConPTY 伪终端支持 | 发布包（实验性） |
| `@earendil-works/pi-schema` | 无需 `eval` 的 JSON Schema 校验器（v1.5.0 引入；draft 2020-12 与 draft 7，编译为纯闭包）；被 **6** 个 workspace 包依赖（`agent`、`ai`、`chord`、`coding-agent`、`durable`、`mcp`；`codemode` 不依赖它，仅依赖 `quickjs-wasi`） | 发布包 |
| `@earendil-works/pi-evals` | **私有评估包**（`package.json` 标 `"private": true`）：基于 `vitest-evals` 的行为评估，含文档提升（documentation-lift）对比实验——`without_docs` 与 `with_docs` 两种 Docker 镜像成对运行并报告通过率差 | 不发布 |

evals 包值得单独一提：它把「文档有没有用」变成可测量的对象——去掉 coding-agent 的 README/CHANGELOG/docs/examples 后 agent 任务通过率掉多少。这是 pi-mono 对「文档是给 agent 读的」这一命题的投资（主仓自定实践；本卷不评估其结论）。

[E102](../_evidence/render.md#e102)

## 发布面与私有面

基线时点：**12 个包中 11 个是公开 npm 发布包**，唯一私有的是 evals。（v1.4.0 为 11 个包 / 10 个公开；v1.5.0 新增 `schema`，公开；本基线仍为 12 包 / 11 公开，没有新包。）应用层已将原内部实验应用家族更名并正式发布为 **`apps/roam` 家族**：`@earendil-works/pi-roam`（`1.11.0`，暴露 `./v1*` 插件 API，含 44 个内置插件、30 份 docs Markdown、`engines.node >= 26.15.1`），以及原生外壳 `apps/roam-mac` 与 `apps/roam-windows`；`apps/p2` 与 `apps/p2-mac` 仍保留。上述 `apps/*` 中除 `@earendil-works/pi-roam` 独立发布外均不计入 `packages/*` 包数。codemode、mcp、env 与 durable 一起构成「实验面」（API 变化不另行通知），与稳定的核心栈（ai/agent-core/coding-agent/tui）区分开。

> **相对 v1.0.3 的包集合变化**：v1.0.3 有 13 个包，v1.2.0 有 11 个。删除了 `packages/client`、`packages/protocol`、`packages/server`（experimental 远程会话三件套，连同 `PROTOCOL_VERSION = 8` 的 CBOR 协议线一并移除，不再发布）；新增 `packages/env`（远程执行环境：SSH daemon、PTY、`listFiles`）。本页旧版曾把 client/protocol/server 列为现存包与「独立底座」。

[E103](../_evidence/render.md#e103)

分层看，12 个包分四类角色：

| 类别 | 包 | 与 Pi 本体的关系 |
|---|---|---|
| 独立底座 | schema、telemetry、chord、codemode、mcp、env | 不依赖 Pi 核心栈（或仅作实验集成），可独立使用 |
| 核心栈 | ai、agent-core、coding-agent、tui | Pi 运行时主体，逐层堆叠 |
| 实验运行时 | durable | 构建于 chord + ai + codemode + schema + telemetry（另含仓外 `@earendil-works/pi-images`）之上的持久化 agent harness |
| 内部质量 | evals | 私有，测量文档与行为，不发布 |

「README 包表只列七个」本身是个信号：表的口径是「Pi CLI 及其支撑库」，codemode/mcp/env/schema 与私有的 evals 虽在仓库内（前四个还是发布包），但被排除在主叙述之外；扩展作者从 README 得到的依赖面印象需要用 `packages.md` 的宿主提供清单校正。

## 核对方法

各包角色与发布状态可按下述方式对基线 tag 复核：

```sh
git show <baseline>:README.md            # 包表
git show <baseline>:packages/<pkg>/README.md
git show <baseline>:packages/<pkg>/package.json | grep -E '"(name|version|private)"'
```

基线时点全部包共享 lockstep 版本、除 evals 外无 `"private": true`；包集合此后可能增删，引用时以 baseline tag 为准。

## 对扩展作者的意义

- **依赖面**：扩展能 import 的稳定面主要是 `pi-coding-agent` 的 `ExtensionAPI` 与 `pi-ai` 的类型（provider 扩展）；durable/env/codemode/mcp 属实验面，扩展仓若依赖它们要自担 API 漂移风险（扩展仓建议）。
- **宿主提供包清单**：Pi 向扩展与 skills 提供五个包，扩展作者须把它们声明为 `peerDependencies` 且不打包（运行时事实）：`@earendil-works/pi-ai`、`@earendil-works/pi-agent-core`、`@earendil-works/pi-coding-agent`、`@earendil-works/pi-tui`、`typebox`。注意宿主提供清单与 README 包表不是一回事：chord、telemetry、durable、schema 均不在宿主提供清单里，扩展要用需写入自身 `dependencies`。

[E104](../_evidence/render.md#e104)
- **lockstep 的含义**：所有公开包同版本同时升级，扩展作者面对的宿主版本面因此是单一坐标（`pi-coding-agent` 的版本即全部提供包的版本），不必各自追踪五个包的兼容矩阵（运行时事实带来的简化）。

[E105](../_evidence/render.md#e105)

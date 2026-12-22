# Pi 扩展 Agent-ready 开发

本语料面向独立开发 Pi 扩展与 Pi package 的仓库，以及研究 AI 时代 agent-friendly 工程组织的架构师与 coding agent，说明怎样理解 agent 时代开发模式的转变，并沿用 Pi 的原生机制组织意图、实现、验证与交付判断。

本目录是一套可独立使用的语料，按逻辑递进组织为四卷：每卷均以 Pi 仓库 `earendil-works/pi` 固定 release tag `v1.11.0`（`968e93846`）的源码、文档、规则、prompts、skills、workflows 为一手来源，不依赖其它研究材料。Pi 没有声明采用一套统一开发方法，本语料不把综合模型写成官方方法。

## 统一入口

不确定从哪卷读起时，先看[**总索引 `00-index.md`**](./00-index.md)（按读者角色选卷路线 + 四卷边界分工）；四卷写作与防跑偏约束见 [`AGENTS.md`](./AGENTS.md)。

## 四卷入口

| 卷 | 读者的问题 | 使用方式 |
|---|---|---|
| [01 · Agent 时代工程思想](./01-agent-era-engineering/README.md) | 为什么面向 agent 的开发与传统开发不同？质量、投资、重写、并发各怎么变？ | 想先建立底层判断与落地路线时先读 |
| [02 · 扩展与 Package 开发](./02-extension-development/README.md) | 新建独立扩展仓后如何起步、选资源、看懂扩展点与依赖面、完成验证与交付？ | 写扩展或 package 时先看[新仓起步](./02-extension-development/01-new-extension-repository.md) |
| [03 · Pi 仓库 Development Harness](./03-repo-harness/README.md) | pi-mono 仓库自身怎样组织 `AGENTS.md`、prompts、skills、会话与成本合同？ | 按参与任务与借鉴模式查阅 |
| [04 · SDLC Reference](./04-sdlc-reference/README.md) | pi-mono 的准入、check、CI、测试、评审与发布精确条件和例外是什么？ | 按问题查阅，并遵守[适用边界](./04-sdlc-reference/08-applicability-boundary.md) |

## 目标读者与适用边界

目标读者有两类：在独立仓库中开发 Pi 扩展、skills、prompt templates、themes 或 package 的 owner 与 coding agent；以及希望把自家仓库改造成适合 agent 工作形态的工程负责人。

**适用边界**：独立扩展仓可以使用 Pi 的扩展运行时、`ExtensionAPI` 合同、skills/prompts/packages 组合、faux provider 测试模式与安装验证方式。pi-mono 主仓库的贡献准入（`lgtm`/`lgtmi`）、CI 矩阵、发布管线与维护者评审属于主仓治理，不会因为使用 Pi 就自动适用于扩展仓；扩展仓应为自己的公开接口、用户可见行为、版本兼容和发布方式指定权威维护位置与验证路径。

正文区分四类陈述：**运行时事实**描述 Pi 接口的实际行为；**主仓要求**说明 pi-mono 自身的贡献、测试与发布规则；**扩展仓建议**是本语料归纳的开发做法；**仓库自定**包括外部扩展仓的组织、审批与发布选择。主仓要求不会因使用 Pi 自动成为外部仓库制度。

## 独立使用与发行

复制本目录的全部内容并保留相对目录结构，即可独立阅读；`verify.mjs` 结构校验零依赖自包含。证据台账的重新生成与对 tag 核验使用仓库根的 `_digested/_evidence/tools/`，因此「核对一手事实」还需要 tag `v1.11.0` 的 checkout 与该工具；离线核对可另备两者。必要术语在卷二[术语页](./02-extension-development/02-terms-and-mental-models.md)解释。

本语料是 tag `v1.11.0` 的快照，不是 `main` 的实时文档。基线之后的新 release 不在本版正文；升级时按 [`_coverage/`](./_coverage/README.md) 的重审触发路径 re-pin，而不是把工作树现状直接写成基线事实。

## 理解从哪里来

本语料对 Pi 的全部一手事实只从 [`earendil-works/pi`](https://github.com/earendil-works/pi/tree/v1.11.0) tag `v1.11.0` 的仓库内容挖出：源码、`packages/coding-agent/docs/`、`AGENTS.md`、`CONTRIBUTING.md`、`.pi/`、`.github/`、`apps/roam/docs/`、`packages/chord/docs/` 与该 tag 的发布产物形态。目录外链接只指向该 tag（正文引用通过 [`_evidence/render.md`](./_evidence/render.md) 的 `[E###]` 集中落址），因此可以独立发行，同时保留回到原始证据的路径。唯一例外是卷一的[外部对照页](./01-agent-era-engineering/09-community-and-industry-perspective.md)：该页显式隔离为「外部视角层」，以纯文本来源索引汇总开源社区、KOL 实践、安全事故与学术实证反例（不写入 `_evidence/claims.json`，也不引入未钉版外链），用于对照本仓归纳的优缺点与避坑项。

## 目录结构

| 路径 | 为什么要有它 | 什么时候需要改它 |
|---|---|---|
| [`00-index.md`](./00-index.md) | 三类读者的速通路由、四卷定位与全局索引 | 增删卷或核心页面时更新 |
| [`AGENTS.md`](./AGENTS.md) | 四卷互斥准入红线、证据坐标与图示规范 | 卷界或写作规范变更时更新 |
| [`01-agent-era-engineering/`](./01-agent-era-engineering/README.md) | 提炼 agent 时代的开发思想、质量策略、投资迁移与落地路线 | 有新的跨流程设计判断或限度修正时更新 |
| [`02-extension-development/`](./02-extension-development/README.md) | 独立扩展仓的生命周期、资源判别、扩展点地图、依赖面与验证交付 | Pi 扩展运行时合同、资源发现或 package 规则变化时复核 |
| [`03-repo-harness/`](./03-repo-harness/README.md) | pi-mono 的 agent 入口规则、prompts、skills、会话账本与成本合同 | 仓库机制清单变化时改（`AGENTS.md`、`.pi/`、`check-entry-graphs`） |
| [`04-sdlc-reference/`](./04-sdlc-reference/README.md) | 查阅 pi-mono 的精确门禁、检查链、CI、测试、评审与发布条款 | 任何一手事实变化（workflows、check、CI、发布）都按 `_coverage` 触发路径改对应页 |
| [`_evidence/`](./_evidence/README.md) | 基线坐标（`corpus.json`）、结构化台账（`claims.json`）与渲染附录（`render.md`） | 升级基线或新增 `[E###]` 引文时更新并重渲染 |
| [`_coverage/`](./_coverage/README.md) | 钉了哪个版本、哪些来源核过、上游什么变化要触发重审 | 每轮挖取/re-pin/重构都留一条带日期的记录 |
| [`verify.mjs`](./verify.mjs) | 语料结构门禁（严格 UTF-8、结尾换行、相对链接与锚点、钉版外链、目录 README、SVG 元数据与引用完整性） | 只在结构规则本身变化时改；同步检查负例 |
| [`verify.test.mjs`](./verify.test.mjs) | 在临时复制的语料副本中测试接受和拒绝条件 | 修改目录或结构约束时更新对应正负例 |

## 验证

修改本目录后，使用 Node 22 运行：

```sh
node _pi_extension_agent_ready_development/verify.mjs
node _pi_extension_agent_ready_development/verify.test.mjs
```

在 pi-mono 仓库根目录还可同时验证证据台账与正文坐标卫生：

```sh
node _digested/_evidence/tools/verify-evidence.mjs --corpus _pi_extension_agent_ready_development --repo .
node _digested/_evidence/tools/check-prose.mjs --repo .
```

`verify.mjs` 检查严格 UTF-8、单个结尾换行、Markdown 相对链接与锚点、目录 README、外链只指向 `v1.11.0` 的 Pi 仓库路径，SVG 图示的固有尺寸、无障碍元数据与正文引用完整性，以及正文里的空引用、编号 link label 与目标页一致、`[E###]` 存在且每条 claim 在其注册页被引用、重复事实计数（skill、prompt、check 步数）等于基线。它不核对远端来源内容，语义引文一致性由 `verify-evidence.mjs` 对照 tag `v1.11.0` 核验。

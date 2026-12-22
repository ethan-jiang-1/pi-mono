# 总索引：按读者分层进入四卷

当写代码的主力从人转向零上下文的 coding agent，仓库本身不再只是源码文件夹，而是 agent 每次进场时读取的规则、工作流与可失败护栏。本语料基于 `earendil-works/pi` 固定 release tag 的一手材料，按「**思想与通用模式 → 扩展与 Package 实战 → 仓库自身 Harness 机制 → 主仓精确 SDLC 条款**」拆为四卷：

```text
_pi_extension_agent_ready_development/
├── README.md                      # 语料总览、基线、验证命令
├── 00-index.md                    # 本页：三类读者速通路线与四卷职责总图
├── AGENTS.md                      # 四卷互斥边界与引用/配图硬约束
├── 01-agent-era-engineering/      # 卷一（10 页 + 24 图）：Agent 时代开发思想、技术判断、外部对照与落地路线
├── 02-extension-development/      # 卷二（5 页 + 8 图）：独立 Pi 扩展/Package 开发、扩展点地图与包依赖面
├── 03-repo-harness/               # 卷三（6 页 + 7 图）：pi-mono 自身如何组织 AGENTS/prompts/skills/会话/成本合同
├── 04-sdlc-reference/             # 卷四（9 页 + 9 图）：pi-mono 主仓准入、check、CI、测试、评审、发布精确条款
├── _evidence/                     # 唯一外部证据台账（corpus.json / claims.json / render.md）
├── _coverage/                     # 基线维护账本与历轮核验记录
└── verify.mjs & verify.test.mjs   # 零依赖自包含结构门禁与正负例测试
```

## 按读者角色选卷

| 你的角色与目标 | 优先路线 | 核心产出 |
|---|---|---|
| **架构师 / 研发负责人**<br>（不一定写 Pi 扩展，想理解为什么面向 agent 的研发流不一样并落地到自家仓库） | [卷一 README](./01-agent-era-engineering/README.md) → [总纲](./01-agent-era-engineering/00-index.md) → [质量靠能失败的东西](./01-agent-era-engineering/02-quality-by-things-that-can-fail.md) → [外部对照](./01-agent-era-engineering/09-community-and-industry-perspective.md) → [落地路线](./01-agent-era-engineering/07-adoption-path.md) | 七条判断、踩坑→红灯闭环、社区吸纳/避坑清单、从第 1 天到第 1 个月的低摩擦试跑方案 |
| **独立 Pi 扩展 / Package 作者**<br>（从零建扩展仓，要对齐 Pi 的生命周期、资源类型、依赖隔离与安装验证） | [卷二 README](./02-extension-development/README.md) → [开发模型总览](./02-extension-development/00-index.md) → [新仓起步](./02-extension-development/01-new-extension-repository.md) → [扩展点地图](./02-extension-development/03-extension-points-map.md) & [Monorepo 分类](./02-extension-development/04-monorepo-taxonomy.md) | 完成度七级阶梯、扩展/skill/template/package 判别、host 五包 `peerDependencies` 约束、faux provider 测试分层 |
| **AI 研发治理 / Harness 研究者**<br>（想深挖 pi-mono 主仓怎么组织规则、prompts/skills、并发 git、门禁、CI 分流与发布恢复） | [卷三总览](./03-repo-harness/00-index.md) → [入口规则](./03-repo-harness/01-agent-entry-rules.md) & [成本合同](./03-repo-harness/05-scope-discipline-and-cost-contracts.md) → [卷四总索引](./04-sdlc-reference/00-index.md) → [适用边界](./04-sdlc-reference/08-applicability-boundary.md) | `.pi/` 程序性合同清单、entry-graph 成本预算、14 步并行 `check` 链、8-job `test` 矩阵（os × name）+ Pi Roam 检查、10 步发布与幂等恢复 |

> **更习惯先看图再读文？** 卷一的 24 张 SVG 已按主题整理成「看图速通路线」，直接打开[卷一图示速读](./01-agent-era-engineering/figures/README.md)即可一眼扫完核心判断、质量护栏、安全切口与避坑清单。

## 四卷怎样分工（不重复同一份事实）

- **[01 · Agent 时代工程思想](./01-agent-era-engineering/README.md)** 讲**为什么与跨仓可迁移判断**：规则读者变成零上下文 agent 后，质量、投资重心、重写经济性、多会话并发与决策权怎么重塑，以及在什么证据下成立、在哪里失效；补上 Pi runtime 的六个技术判断（run、上下文、界面、工具、provider、安全），并在[09 页](./01-agent-era-engineering/09-community-and-industry-perspective.md)引入独立隔离的外部社区、KOL 与实证对照层，明确吸纳什么与避开什么。
- **[02 · 扩展与 Package 开发](./02-extension-development/README.md)** 讲**独立扩展仓要用的 Pi 接口与开发路径**：把原本散在两卷里的变更路径、术语、扩展点地图（`ExtensionAPI` / MCP / Codemode / VirtualModel）与 12 包依赖面收拢到一个入口。
- **[03 · Pi 仓库 Development Harness](./03-repo-harness/README.md)** 讲**pi-mono 自身如何接待 coding agent**：只看仓库自我组织机制（`AGENTS.md` 15 节结构、7 个 prompts、5 个 skills、JSONL v3 会话树与 `/ir`、最小核心与入口图预算）。
- **[04 · SDLC Reference](./04-sdlc-reference/README.md)** 讲**pi-mono 主仓流程的精确条款与适用边界**：贡献 gate、`issue-analysis` CI 流水线、`check` 14 步并行管线、CI 矩阵、四层测试、人机评审分工、lockstep 发布与 `build-binaries.yml` 恢复。

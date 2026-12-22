# Agent 时代思想层图示（看图速读）

本目录保存 `01-agent-era-engineering/` 正文使用的全部 24 张 SVG 图示，不向其它卷提供共享图。

如果不想逐页读完长文，按下面四条「看图速通路线」依次扫图，5 分钟即可抓住本卷全部核心结论与避坑点；需要细看依据时再点对应正文页。

## 主入口

从 [`../00-index.md`](../00-index.md) 进入思想层正文；本页按「先看图、再查文」组织速读路线。

## 按图速通路线（推荐先看 9 张核心图）

| 速读阶段 | 先看这几张图 | 一眼看懂什么 |
|---|---|---|
| **1. 建立底盘（2 张）** | [`agent-era-overview.svg`](./agent-era-overview.svg) → [`traditional-vs-agent-era.svg`](./traditional-vs-agent-era.svg) | 易失会话 vs 持久仓库 vs 问责的人；传统开发与 agent 时代的十维对照 |
| **2. 怎么保质量与防假绿（2 张）** | [`quality-layers.svg`](./quality-layers.svg) → [`llm-habits-to-rules.svg`](./llm-habits-to-rules.svg) | 六层质量护栏；哪些规则靠机械红灯、哪些靠对抗评审 |
| **3. 外部视角：吸纳什么、避开什么（3 张）** | [`community-adopt-vs-avoid.svg`](./community-adopt-vs-avoid.svg) → [`harness-evolution-and-cost-trap.svg`](./harness-evolution-and-cost-trap.svg) → [`agent-security-lethal-trifecta.svg`](./agent-security-lethal-trifecta.svg) | 社区/KOL 共识与避坑总表；2×2 控件矩阵 + ETH Zurich/Fowler/Bitter Lesson 实证；Lethal Trifecta 与四道 OS 安全切口 |
| **4. 落地与规模取舍（2 张）** | [`community-governance-spectrum.svg`](./community-governance-spectrum.svg) → [`adoption-path.svg`](./adoption-path.svg) | 门禁/工具/并发/兼容四条光谱怎么对号入座；第 1 天到第 1 个月的最小试跑路径 |

## 全部 24 张图示清单

| 文件 | 拥有它的正文页 | 一句话看点 |
|---|---|---|
| `agent-era-overview.svg` | [`../00-index.md`](../00-index.md)（七条判断） | 易失 agent 会话、持久仓库与问责人的读写证据流 |
| `traditional-vs-agent-era.svg` | [`../00-index.md`](../00-index.md)（传统与 agent 时代的对照） | 传统开发与 pi-mono 观察做法的十个维度对照 |
| `failure-to-rule-loop.svg` | [`../01-who-the-rules-are-for.md`](../01-who-the-rules-are-for.md)（判断） | 踩坑沉淀为持久规则/文档/测试的闭环 |
| `where-knowledge-lives.svg` | [`../01-who-the-rules-are-for.md`](../01-who-the-rules-are-for.md)（人在哪里之前） | 六层知识归属：一条知识该放在哪个载体 |
| `quality-layers.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（问题） | 质量保障六层结构总览 |
| `check-chain.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（一、可机械判断的） | pre-commit、14 步并行 check 链、CI（含 8-job 测试矩阵与 Pi Roam 检查）与链外检查的时间轴 |
| `llm-habits-to-rules.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（二、不能机械判断的） | LLM 固有习惯对照表：机械检查 vs 评审约定 |
| `adversarial-review-loop.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（二、不能机械判断的） | 先落地跑起来、真人上手迭代，再做核心层双模型评审回合的五步闭环 |
| `test-rules-by-failure.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（三、防假绿） | `testing.md`「## The rules」十二条规则按防哪类失败分组 |
| `mutation-check.svg` | [`../02-quality-by-things-that-can-fail.md`](../02-quality-by-things-that-can-fail.md)（三、防假绿） | 变异检查流程（`testing.md` 第 12 条，27 个 `mutations.ts`）：撤销修复后验证测试是否真红 |
| `cost-shift.svg` | [`../03-where-investment-moves.md`](../03-where-investment-moves.md)（判断） | SDLC 各环节变贵与变便宜的投资迁移（设计入文档、上手验收、范围化评审） |
| `human-agent-swimlane.svg` | [`../03-where-investment-moves.md`](../03-where-investment-moves.md)（人的时间） | 人、开发 agent、评审 agents 与机器在一次改动里的出场分工 |
| `slice-vs-bottom-up.svg` | [`../04-rewrite-is-cheap.md`](../04-rewrite-is-cheap.md)（判断） | 垂直切片 vs 自底向上的差异与 slice 推进流程（22 份 `slice-*.md`） |
| `rewrite-economics.svg` | [`../04-rewrite-is-cheap.md`](../04-rewrite-is-cheap.md)（对扩展仓作者之前） | 存储数据版本升级与旧库迁移测试，以及动作的三种许可边界 |
| `git-discipline.svg` | [`../05-concurrency-and-decision-rights.md`](../05-concurrency-and-decision-rights.md)（一、并发） | 共享工作树 git 禁令与 Pi Roam 小步直推 `main` / 按需 worktree |
| `decision-rights.svg` | [`../05-concurrency-and-decision-rights.md`](../05-concurrency-and-decision-rights.md)（二、谁能决定） | Pi Roam 五层 `Who decides` 决策权与带代码的向 Mario 提问格式 |
| `prompt-role-contracts.svg` | [`../05-concurrency-and-decision-rights.md`](../05-concurrency-and-decision-rights.md)（四、行为合同） | `is`/`pr`/`wr` 角色合同与 CI 接续路由 |
| `evidence-confidence.svg` | [`../06-limits-and-counter-evidence.md`](../06-limits-and-counter-evidence.md)（证据不足） | 七条判断的仓库内证据强度与缺口 |
| `adoption-path.svg` | [`../07-adoption-path.md`](../07-adoption-path.md) | 第 1 天到第 1 个月五步试跑与按规模取舍 |
| `runtime-design-principles.svg` | [`../08-runtime-design-principles.md`](../08-runtime-design-principles.md)（问题） | Pi runtime 的六个技术判断总览 |
| `community-adopt-vs-avoid.svg` | [`../09-community-and-industry-perspective.md`](../09-community-and-industry-perspective.md)（为什么需要这一页） | 外部视角三栏总览：高共识优点 / 实证反例 / 灰区取舍 |
| `harness-evolution-and-cost-trap.svg` | [`../09-community-and-industry-perspective.md`](../09-community-and-industry-perspective.md)（一、社区与 KOL 高度认同的优点） | Harness 2×2 控件矩阵 + ETH Zurich / Fowler / Bitter Lesson 三组实证 |
| `agent-security-lethal-trifecta.svg` | [`../09-community-and-industry-perspective.md`](../09-community-and-industry-perspective.md)（坑 3） | 致命三元组、2026 OpenClaw/ClawHub 事故链与四道 OS 切口 |
| `community-governance-spectrum.svg` | [`../09-community-and-industry-perspective.md`](../09-community-and-industry-perspective.md)（三、对照决策表） | 门禁、工具、并发与兼容边界四条按规模对号入座光谱 |

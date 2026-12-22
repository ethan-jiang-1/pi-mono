# 总纲：七条判断

先给结论。后面各页逐条展开并给证据。

## 七条判断

![总览：易失的 agent 会话、持久的仓库、问责的人，以及它们之间的读写与证据流向](./figures/agent-era-overview.svg)

1. **规则的读者是零上下文的 agent。** 一个新同事会问人、会记住昨天的对话；agent 每次从零开始，只有仓库里的文件。所以规则必须写成指令，放在会被自动读入的位置，而不是靠口耳相传。（[01](./01-who-the-rules-are-for.md)）
2. **把 agent 的失败模式写成规则，负知识写进会被读到的文件。** 规则针对的是 LLM 写代码的固有习惯（过度防御、乱造辅助函数、猜 API），不是通用的好品味。负知识落在三处：根 `AGENTS.md` 的禁令、与代码同一提交修的文档、以及评审复现变成的测试。（[01](./01-who-the-rules-are-for.md)）
3. **质量来自「能失败的东西」，不来自人逐行读。** 可机械判断的写成会红的检查；不能机械判断的，用另一个视角的对抗评审；评审发现的每个问题变成一个测试。（[02](./02-quality-by-things-that-can-fail.md)）
4. **实现变便宜，判断变贵。** 稀缺资源从工程师写码的小时数，变成设计质量、维护者注意力、验收的可信度。投资随之从「写」移向「想清楚、拦在门口、验得准」。（[03](./03-where-investment-moves.md)）
5. **重写便宜，所以早删、不保兼容、按垂直切片推进。** 自底向上会让每一层去猜还不存在的调用者；agent 猜得又快又多，错得也又快又多。（[04](./04-rewrite-is-cheap.md)）
6. **决策权必须显式，agent 不替人决定。** 谁拥有哪些文件、谁能改变什么、哪些问题必须问人，都写成规则；向人提问有固定格式，依赖答案的工作等待。多个 agent 并发时，权限边界还要覆盖 git 操作。（[05](./05-concurrency-and-decision-rights.md)）
7. **人仍然负责，但负责的方式变了。** 人不再靠读每一行 diff 来负责，而靠：把设计写进文档、在该拍板的地方拍板、让改动先跑起来由人上手、再看评审回合。（[01](./01-who-the-rules-are-for.md)、[03](./03-where-investment-moves.md)）

## 六个技术判断与外部对照

七条判断讲流程；runtime 还有六个技术判断，解释 Pi 本体为什么能在真实会话里工作：一次 run 是可检查的状态机、上下文是稀缺资源、一个 agent core 多界面、工具是合同、provider/model 可替换、安全边界在 OS。详见[技术判断：Pi 的 runtime 为什么成立](./08-runtime-design-principles.md)。

把 pi-mono 的做法放到更广泛的 2025–2026 开源社区、KOL 实践（Harness Engineering、Bitter Lesson、反 slop 治理）与实证研究（`AGENTS.md` 成本与成功率基准、重型 harness 成本实验、Skill 供应链安全事故）中交叉对照，明确**吸纳什么、避开什么、按条件取舍什么**，见[外部对照：开源社区、KOL 共识与实证反例](./09-community-and-industry-perspective.md)。

## 传统开发与 agent 时代的对照

![传统程序开发与 agent 时代开发的十个维度对照](./figures/traditional-vs-agent-era.svg)

| 维度 | 传统程序开发 | pi-mono 观察到的做法 |
|---|---|---|
| 规则载体 | 人脑、wiki、入职培训 | 仓库根 `AGENTS.md` 自动进入上下文；`.pi/prompts` 与 `.pi/skills` 随仓库版本化 |
| 规则内容 | 通用的好品味、风格指南 | 针对 agent 习惯的具体禁令（禁多余运行时检查、禁一行辅助函数、不凭记忆猜 API 等） |
| 质量把关 | 人评审 diff | 机械检查 + 变异检查 + 两个新开的 agent 读整笔改动（仅覆盖 base 与核心层，先落地跑起来再评审） |
| 评审产出 | 评论、修完即忘 | 每个评审复现变成回归测试；坑表已删，负知识落入规则与同提交修的文档 |
| 稀缺资源 | 工程师写码的小时数 | 维护者注意力、设计质量、验收的可信度 |
| 入口 | 欢迎一切贡献 | 新贡献者的 issue/PR 默认自动关闭，维护者 `lgtm` 放行 |
| 变更成本观 | 重写昂贵，保兼容、加适配层 | 重写便宜，不保兼容，垂直切片，旧版只当灵感，早删（删前先问）；存量数据改形状带迁移与旧库测试 |
| 协作模型 | 一人一分支 | 同目录多会话并发，显式路径小步直推 `main`；仅不能分步落地的工作用独立 worktree |
| 决策权 | 隐性：谁资深谁拍板 | 显式 `Who decides` 五层边界；带代码的固定提问格式，依赖答案的工作等待，决策写入 `target-api.md` 或文档 |
| 完成的定义 | 合并 | 小步落地 `main` → 部署到测试 Pi、提出者桌面与手机上手迭代 → 核心层走评审回合 |

这张表是对照，不是二值判断：传统团队也有 lint、CI 与 code review；变化的是瓶颈位置与默认读者，而不是这些机制存在与否。把对照读成「传统团队不测试」会高估差异。

## 证据口径与看图入口

- `01`–`08` 页的一手来源全部来自 [`earendil-works/pi` tag `v1.11.0`](https://github.com/earendil-works/pi/tree/v1.11.0)，包括 `AGENTS.md`、`CONTRIBUTING.md`、`scripts/`、`biome.json`、`apps/roam/docs/`、`packages/chord/docs/slices.md`。其中 `apps/roam/docs/process.md`、`testing.md`、`things-decisions.md`、`names.md` 与 `packages/chord/docs/slices.md` 是 pi-mono 团队用 agent 干活的真实流程，其它三卷较少引用，本卷作为主要证据。
- `09` 页（[外部对照](./09-community-and-industry-perspective.md)）显式隔离为外部视角层，综合公开社区讨论、KOL 实践、安全通告与学术实证研究，不写入 `_evidence/claims.json`，用于交叉校验本卷判断的优点与盲区。
- 所有判断均属本语料综合，不是官方方法论；每页末尾写明限度。想跳过长文先看全貌，直接进入[卷一图示速读](./figures/README.md)。

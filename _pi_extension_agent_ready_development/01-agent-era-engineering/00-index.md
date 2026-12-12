# 总纲：七条判断

先给结论。后面各页逐条展开并给证据。

## 七条判断

![总览：易失的 agent 会话、持久的仓库、问责的人，以及它们之间的读写与证据流向](./figures/agent-era-overview.svg)

1. **规则的读者是零上下文的 agent。** 一个新同事会问人、会记住昨天的对话；agent 每次从零开始，只有仓库里的文件。所以规则必须写成指令，放在会被自动读入的位置，而不是靠口耳相传。（[01](./01-who-the-rules-are-for.md)）
2. **把 agent 的失败模式写成规则，把踩过的坑写成表。** 规则针对的是 LLM 写代码的固有习惯（过度防御、乱造辅助函数、猜 API），不是通用的好品味。踩过的坑记成「错误 → 修法」表，让下一个 agent 不再重踩。（[01](./01-who-the-rules-are-for.md)）
3. **质量来自「能失败的东西」，不来自人逐行读。** 可机械判断的写成会红的检查；不能机械判断的，用另一个视角的对抗评审；评审发现的每个问题变成一个测试。（[02](./02-quality-by-things-that-can-fail.md)）
4. **实现变便宜，判断变贵。** 稀缺资源从工程师写码的小时数，变成设计质量、维护者注意力、验收的可信度。投资随之从「写」移向「想清楚、拦在门口、验得准」。（[03](./03-where-investment-moves.md)）
5. **重写便宜，所以早删、不保兼容、按垂直切片推进。** 自底向上会让每一层去猜还不存在的调用者；agent 猜得又快又多，错得也又快又多。（[04](./04-rewrite-is-cheap.md)）
6. **决策权必须显式，agent 不做决定。** 谁拥有哪些文件、谁能改变什么、哪些问题必须问人，都写成规则。多个 agent 并发时，权限边界还要覆盖 git 操作。（[05](./05-concurrency-and-decision-rights.md)）
7. **人仍然负责，但负责的方式变了。** 人不再靠读每一行 diff 来负责，而靠：把意图写清楚、在动工前定取舍、要求实现者能解释自己的代码、在真实设备上验收。（[01](./01-who-the-rules-are-for.md)、[03](./03-where-investment-moves.md)）

## 六个技术判断

七条判断讲流程；runtime 还有六个技术判断，解释 Pi 本体为什么能在真实会话里工作：一次 run 是可检查的状态机、上下文是稀缺资源、一个 agent core 多界面、工具是合同、provider/model 可替换、安全边界在 OS。详见[技术判断：Pi 的 runtime 为什么成立](./08-runtime-design-principles.md)。

## 传统开发与 agent 时代的对照

![传统程序开发与 agent 时代开发的十个维度对照](./figures/traditional-vs-agent-era.svg)

| 维度 | 传统程序开发 | pi-mono 观察到的做法 |
|---|---|---|
| 规则载体 | 人脑、wiki、入职培训 | 仓库根 `AGENTS.md`，自动进入上下文 |
| 规则内容 | 通用良好实践 | 针对 agent 习惯的禁令（禁多余运行时检查、禁一行辅助函数等） |
| 质量把关 | 人评审 diff | 两个新开的模型从不同角度评审，轮流到都清零 |
| 评审发现 | 评论、修完即忘 | 每个复现变成测试，每个坑进「Mistakes we made」表 |
| 稀缺资源 | 工程师小时 | 维护者注意力、设计质量 |
| 入口 | 欢迎一切贡献 | 新贡献者默认自动关闭，维护者批准后放行 |
| 变更成本观 | 重写昂贵，保兼容 | 重写便宜，不保兼容，早删 |
| 协作模型 | 一人一分支 | 多 agent 并发同一工作树，显式 git 纪律 |
| 完成的定义 | 合并 | 评审清零 + 人的 sign-off（讲解、真机测试） |

这张表是对照，不是二值判断：传统团队也有 lint、CI 与 code review；变化的是瓶颈位置与默认读者，而不是这些机制存在与否。把对照读成「传统团队不测试」会高估差异。

## 证据口径

- 一手来源全部来自 [`earendil-works/pi` tag `v1.8.0`](https://github.com/earendil-works/pi/tree/v1.8.0)，包括 `AGENTS.md`、`CONTRIBUTING.md`、`scripts/`、`biome.json`、`apps/p4/docs/`、`packages/chord/docs/slices.md`。
- 其中 `apps/p4/docs/process.md`、`testing.md`、`chord-practices.md` 与 `packages/chord/docs/slices.md` 是 pi-mono 团队用 agent 干活的真实流程，其它三卷较少引用，本卷作为主要证据。
- 判断是本语料综合，不是官方方法论。每页末尾写明限度。

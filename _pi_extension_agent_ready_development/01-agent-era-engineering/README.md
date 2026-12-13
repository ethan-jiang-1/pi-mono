# Agent 时代的开发思想

本卷是语料的思想层：回答「当主要写代码的是 agent、人负责方向和验收时，开发方式与传统程序开发到底差在哪里」。pi-mono 是样本，不是答案：本卷从它的规则、门禁、流程文档、runtime 文档与源码里归纳判断，每条判断都挂到 tag `v1.10.0` 的一手证据，并写明它的限度。

其它三卷回答「Pi 是什么、怎么做」；本卷回答「为什么这样做在 agent 时代是合理的」。读者可以不写任何 Pi 扩展，只想知道怎样把自己的仓库和流程改造成适合 agent 工作的形态，也能读这一卷。

## 页面

| 页面 | 回答什么 |
|---|---|
| [总纲](./00-index.md) | 七条判断、传统与 agent 时代的对照、证据口径 |
| [规则的读者变了](./01-who-the-rules-are-for.md) | 为什么说 pi-mono 面向 agent 而不是人，人在哪里 |
| [质量靠能失败的东西](./02-quality-by-things-that-can-fail.md) | 门禁、对抗评审、变异检查、成本合同的独特点 |
| [投资重心的迁移](./03-where-investment-moves.md) | SDLC 里什么变贵了、什么变便宜了 |
| [重写便宜时的工程方法](./04-rewrite-is-cheap.md) | 垂直切片、不保兼容、删除优先 |
| [多 agent 并发与决策权](./05-concurrency-and-decision-rights.md) | 同一工作树里多个 agent、谁能决定什么 |
| [限度与反例](./06-limits-and-counter-evidence.md) | 哪些结论证据不足，哪些不能照搬 |
| [落地路线](./07-adoption-path.md) | 给独立扩展仓的最小起步，按规模取舍 |
| [技术判断：Pi 的 runtime 为什么成立](./08-runtime-design-principles.md) | run 状态机、上下文工程、一个 core 多界面、工具合同、provider 可替换、安全边界在 OS |
| [外部对照：开源社区、KOL 共识与实证反例](./09-community-and-industry-perspective.md) | 走出单仓视角：社区与 KOL 认同哪些优点、实证与安全事故暴露哪些坑、团队应吸纳什么与避开什么 |

## 口径

本卷 `01`–`08` 页正文的判断属于**本语料综合**：是对可观察机制的归纳，不是 Pi 官方宣布的方法论。事实陈述（规则原文、脚本行为、配置值）以 blockquote 或钉版链接给出，可逐条核对。主仓要求不会因使用 Pi 自动适用于扩展仓。`09` 页为**外部对照层**，汇总公开社区讨论、KOL 文章、安全通告与实证研究，与仓库内一手证据严格隔离，不纳入 `_evidence/claims.json` 对 tag 的机械核验。

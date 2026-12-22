# 质量靠能失败的东西

## 问题

agent 写码很快，人逐行读 diff 跟不上。如果质量保障还靠「人认真评审」，吞吐一上来就失效。pi-mono 的回答不是「更仔细地读」，而是让尽可能多的要求变成**会失败的东西**：红灯、预算、对抗评审、反作弊测试。

![质量保障的六层结构](./figures/quality-layers.svg)

## 一、可机械判断的，写成检查，并且按「已经出过事」来写

![门禁在时间轴上的位置：pre-commit、check 链、CI 与链外检查](./figures/check-chain.svg)

根 `npm run check` 改为 **14 步并行**脚本 `scripts/check.mjs`（见 `package.json`，[E128](../_evidence/render.md#e128)）：根侧 10 项（Biome `--changed`、`model type comparisons`、依赖精确版本、运行时依赖、TS 相对导入、入口图预算、安装锁、`tsc` 增量缓存、示例 `tsc`、浏览器冒烟）加 `roam` 侧 4 项（`roam biome`、`roam tsc`、`roam machine paths`、`roam mutation paths`）。`typescript` 已升至 `7.1.1-rc`。几个值得单独说的设计：

**入口图是成本合同。** `scripts/check-entry-graphs.mjs`（[E128](../_evidence/render.md#e128)） 开头的注释写明动机：

> A package's `exports` map is the only place that says which modules are public, and one stray `export *` can silently make a narrow entry drag an entire barrel: importing a 1-file pure function through a barrel costs ~37 MB of evaluated module graph, and nothing fails until someone measures a process.

它给每个导出入口一个文件数预算和禁入路径，让这种退化在提交时失败。这类问题的特点是：功能完全正确、测试全绿，只有成本在悄悄增长。agent 为「方便」顺手加一个 `export *`，人评审几乎看不出来。

**依赖和数据也算发布物。** `check-pinned-deps` 要求所有 registry 依赖（含内部包）精确版本；`install-lock` 由生成器校验；`check-lockfile-commit` 在 pre-commit 拦下 lockfile 变更，需要显式环境变量才放行；`check-released-changelogs` 检查已发布版本；模型目录有发布前兼容检查。思路一致：**任何会被下游消费的产物，都要有一个会红的守门人**。

**一个踩坑对应一条自定义检查。** `scripts/check-model-type-comparison.mjs`（[E128](../_evidence/render.md#e128)；替代了原 Grit 插件以省下整个 lint 运行的开销）只做一件事：禁止直接拿 `model.type` 和 `"chat"` 比较，因为「Chat models may omit `type`」。这是「出过 bug，就把它变成永久的红灯」的最小样本。

**TypeScript 语法限制进了配置。** `tsconfig.base.json`（[E128](../_evidence/render.md#e128)） 开启 `erasableSyntaxOnly`，对应 `AGENTS.md` 里「只使用可擦除语法」的规则：规则变成编译错误。

## 二、不能机械判断的，不假装能，转给对抗评审

![规则对准 agent 的习惯：哪些有机械检查，哪些只靠评审](./figures/llm-habits-to-rules.svg)

![先跑起来、再做评审回合的闭环](./figures/adversarial-review-loop.svg)

并非所有规则都有脚本。`biome.json` 里 `noExplicitAny` 是 `off`，而 `AGENTS.md` 写「No `any` unless absolutely necessary」；`apps/roam` 已纳入根 `npm run check`（`roam` 侧 4 项并行检查），`apps/p2` 仍在其外，由自己的 `npm run check` 负责。这说明：**多数 Code Quality 规则是散文，由评审而不是 lint 执行**。

`apps/roam/docs/process.md` 对这部分的做法是（[E129](../_evidence/render.md#e129)）：

> **Then the review rounds**, for code in the base, `/v1*`, the things layer, the harness, Chord or Durable: two fresh agents read the whole change with the area's guide. **Opus**: fit with the design, clean and simple code ... **Astra**: correctness and robustness (concurrency, failures, cost). Bugs and design misfits are fixed in follow-up commits; a reviewer's reproduction becomes a test named after its rule.

要点：

- **全新的 agent**：不带写码时的上下文，没有「自己写的所以觉得对」的偏见。
- **两个不同角色**：一个查契合与简洁，一个查正确性与健壮性（并发、失败、成本）。
- **范围有限**：评审回合只覆盖 base、`/v1*`、things layer、harness、Chord 与 Durable；插件与 UI 没有单独回合，靠 main 上的 code review。
- **顺序变了**：先落地、部署到测试 Pi、有人上手，再评审；发现的问题在后续提交里修，不再是「Review ↔ Polish 轮转到清零」。
- **每个复现变成测试**，名字取自它钉住的规则（[E138](../_evidence/render.md#e138)）。

评审者也被写进规则里：`AGENTS.md` 要求评审人汇报时，「等所有报告到齐再给一份汇总，不要零散转述」。

## 三、测试自己要防「假绿」

![testing.md 十二条按防什么分组](./figures/test-rules-by-failure.svg)

![变异检查的流程与三种结果](./figures/mutation-check.svg)

`apps/roam/docs/testing.md`（[E129](../_evidence/render.md#e129)） 的十二条里，有几条是传统流程里少见的：

| 规则 | 防什么 |
|---|---|
| 无固定超时（规则 3）：等待本身不设截止时间，用例超时（120 s）为唯一挂起保险，`within` 打印等待名 | 高负载机器下因硬编码短超时引发的误报红灯 |
| 查询计划（规则 6）：每个命名查询做 `EXPLAIN QUERY PLAN`（`assertPlans`） | 查询在小数据下正确、在大数据下全表扫描或落入临时 B-tree |
| 工作量计数（规则 7）：用 Chord 计数指标（`chord.query.runs`、`pi.things.world-*`）断言「做了多少工作」 | 功能正确但成本悄悄放大 |
| GC 测试（规则 8）：每个缓存是 `WeakMap`（禁模块级强缓存），丢掉 owner 后断言 `collected` | 缓存泄漏或在重载后拖住旧代码 |
| 串行与高负载（规则 9）：套件在 `--test-concurrency=1` 和四路 `npm test` 并发下都通过 | 靠偶然时序通过的脆弱测试 |
| 评审复现变成测试（规则 11）：评审者写出的复现沉淀为以规则命名的回归测试 | 同一个洞被二次发现 |
| 变异检查（规则 12）：在 Pi Roam 的副本里逐条撤销规则与修复，测试必须在**该规则自己的断言**上失败；每条规则各跑一份副本，旁路运行不阻塞提交 | 删掉实现后套件仍然绿的「空转测试」；失败在别处（`ELSEWHERE`）也不算 |

把这些放在一起看：agent 能轻易写出「通过但没证明什么」的测试，所以重点转到**证明测试本身有牙**。

## 四、测试不得花钱、不得碰真服务

`AGENTS.md`：agent 不得直接跑全量 vitest（因为 e2e 在有端点或鉴权环境变量时会激活），要走 `./test.sh`；`packages/coding-agent/test/suite/` 必须使用 `harness.ts` 加 faux provider，「No real provider APIs, keys, or paid tokens」；也不得在用户没要求时运行 `npm test`。这是对 agent **副作用和开销**的显式限制：agent 不会自己判断一次测试要花多少钱或会连到哪里。

## 五、入口门也是质量策略

自动关闭新人 issue/PR、`lgtm` 才能提 PR、文档要求「一屏能读完」，本质上是把低质量输入挡在审查之前。AI 可以帮忙去重和归纳，但：

> It is not trusted to make final maintainer decisions. ... Human review remains the final gate.

## 对扩展仓作者

- 先找出你的仓库里「功能对、成本悄悄变坏」的退化点，为它写一个预算检查。
- 出一次 bug，就加一条永久的红灯，哪怕只有十行。
- 评审用新开的 agent，并指定一个专门找碴的角色；评审者的复现必须落成测试。
- 为每条关键规则做一次变异检查：撤销它，看测试是否因它而红。
- 在 `AGENTS.md` 里明写测试的副作用边界（不得连真服务、不得花钱）。

## 限度

- 仓库没有提供「变异检查」的全仓覆盖率，只能说这是 Pi Roam 的要求；工具（`apps/roam/test/mutate.ts`）与清单集中在 `apps/roam`（共 27 个 `mutations.ts`：25 个插件内 `apps/roam/plugins/*/test/mutations.ts` 加上 `apps/roam/test/mutations.ts` 与 `apps/roam/test/things/mutations.ts`），根仓库 `packages/*` 没有同等要求。
- 根 `npm run check` 已纳入 `apps/roam`（`roam` 侧四项子任务，含 `roam mutation paths` 保证规则定位未失配），但仍不覆盖 `apps/p2`；`apps/p2` 自己有 `npm run check`。读者不要把整个仓库的质量归因于根 check 一条链。
- 双模型评审在 `process.md` 里写的是 Pi Roam 的流程，其中点名的模型是团队当时的选择，不是对扩展仓的要求。
- 本基线的评审回合只覆盖 base、`/v1*`、things layer、harness、Chord 与 Durable；插件与 UI 靠 main 上的 code review，不要把「双模型评审」读成全仓每笔改动都跑。

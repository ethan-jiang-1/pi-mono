# harness/ — pi 作为 harness 平台的评价层

## 版本史

> **sync-0016–0017（v1.6.1→v1.8.0，基线 v1.8.0 `867444aa6`）**：治理面的变化很小、但方向变了——v1.7.0 新增 **Code Quality：不要用序列化比较值**（`JSON.stringify`/规范 JSON/拼文本键；按 identity 或逐字段比较，`Map` key 的唯一文本键构建一次就留着；`6ebd63108`），并把键位常量名从 `DEFAULT_EDITOR_KEYBINDINGS`/`DEFAULT_APP_KEYBINDINGS` 改成 **`TUI_KEYBINDINGS`**（`packages/tui`）/ **`APP_KEYBINDINGS`**（`packages/coding-agent`）；v1.8.0 新增 **Working on p4** 一节，p3 节注明 guides 已随 target API 迁到 `apps/p4/docs/`。check 链仍是 9 步、脚本行号不变。**这是第一条"性能成本"型 Code Quality 规则**（不再只是边界/类型），且与 p3→p4 的大规模重写同轮落地。[3.4](03-Discipline/3.4_engineering_rules.md) 已补 0016/0017 两行规则史与第三条纵深判断；其余篇目经影响矩阵核对无受影响断言。
>
> **sync-0012–0015（v1.5.1→v1.6.1，基线 v1.6.1 `ef4a1cfcc`）**：本目录的受影响面在 **AGENTS.md 与 check 链**（评价对象是治理面）——四轮新增三条 Code Quality 规则（禁运行时检查类型已保证值 / 修法先看 sibling / tagged union 禁 `in`）与 Reviews 节；Chord v2 Code Style 绑定范围从 `src/next/` 扩到全包（路径 `docs/next`→`docs`、`test/next/examples`→`test/examples`）；新三节为 apps 层立法（p2 插件 / p2 Web UI / p3）；`apps/p2` 划出根 check/测试，Chord/Durable 完整套件需先 `npm run build`；check 链 8→9 步（v1.5.0 加 examples tsc），v1.6.0 增链外 `check:released-changelogs`。durable 的 ToolPark/Signals/Gates 等机制变化记在 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md)，本目录不复述机制。[3.4](03-Discipline/3.4_engineering_rules.md) 已补"sync-0012–0015 规则变化"节；其余篇目经影响矩阵核对无受影响断言。
>
> v1.4.0 时写的是"本区间事件面无新增（`types.ts` 逐字节未变）"——**v1.5.0 已不成立**：`core/extensions/types.ts` +27/−3（三笔提交：`#11630` keybinding hints、`#11471` blocked program status、messageId/timestamp）。本轮 harness 侧真正的变化在 **durable**：`watchEvents()`/`AgentEvent` 整套删除，改 `ConversationView` 窗口化 + `observeCommits()`；`Storage.commit()` 换形；进度写入 deferred。行号与计数按 v1.5.0 重锚。
>
> **上一基线**：`v1.2.0`（tag `06a466935`）。此前为 `v1.0.0`（tag `a13d35a74`）。源码锚点对应 v1.4.0 tag；本区间内的实质变化见下条。本目录是 2026-08-24 新增的评价维度，与 [`agent/`](../agent/)（机制解剖）和 [`integration/`](../integration/)（外部嵌入）并列。
> v0.84.3 变更：内置工具 7→8（`ToolName` 联合 `tools/index.ts:95`）；`ExtensionAPI` `on()` 重载 34→36（v0.84.4 新增 `ui_prompt_start`/`ui_prompt_end`；注意重载列表含 3 个多行格式——`session_before_switch`/`session_before_compact`/`before_provider_request`——单行 grep 口径会少计 3）；1.4 新增"失败 factory 状态丢弃"护栏（#8424）。v0.84.4 变更：扩展事件新增 `ui_prompt_start`/`ui_prompt_end`（#8355）、runner.ts +52 行（相关锚点已重锚）；本目录相关篇目已同步。v0.86.1 变更（[`_change_log/0006`](../_change_log/0006-v0.84.4-to-v0.86.1.md)）：`on()` 36→37（`cache_warming_decision`）且全部返回 unsubscribe（#8967）；`AgentHarness` stub 世界被 durable drive 运行时取代（2.3 与 4.1 相关评价已加警示）。v1.0.0 变更（[`_change_log/0007`](../_change_log/0007-v0.86.1-to-v1.0.0.md)）：**2.2 整篇重写**——MCP 于 v1.0.0 被采纳（独立包 + 内置扩展，"无互操作"论断失效），ACP 仍缺席；**2.3 整篇改写**——内层 harness 已移出 pi-agent-core 由 durable 事实承接；`on()` 37→41（`provider_stream_event`/`context_with_system` 等）。
> **v1.2.0 复核（[`_change_log/0009`](../_change_log/0009-v1.0.3-to-v1.2.0.md)）**：本目录两处关键计数在 v1.2.0 **未变**——`ExtensionAPI.on()` 仍为 **41** 个重载、`ToolName` 仍为 **8** 个内置工具（`read`/`bash`/`powershell`/`edit`/`write`/`grep`/`find`/`ls`，`core/tools/index.ts:95`）。**路径无迁移**（更正）：`src/core/{tools,extensions}/` 在 v1.0.3 与 v1.2.0 **都是**该位置，`src/tools/` 从未存在；`src/extensions/`（mcp/codemode/tool-search/llama）是**另一棵**并存的树，在 v1.2.0 仍在（本区间改 13 文件）。本区间真实的结构变化是 `src/client/` 被删除。**行号锚点则普遍漂移**：`core/extensions/types.ts` 2,262 → **2,304** 行、`runner.ts` 1,560 → **1,565** 行、`agent-session.ts` 约 −155 行漂移。extensions 事件面新增 `before_agent_start` 的 union 形态、`reachesTools`、`ToolNamespace.aliases`（详见 [`../extensions/`](../extensions/)）。experimental remote runtime 全栈（`src/experimental/services/` 等）已于 v1.2.0 删除，只余 `source-resolver.ts`。

> **本轮局部复核**：理念关联的 [05-Design-Causality](05-Design-Causality/README.md)正文与图示核对到 `cb18c7cbc89d5becbb4ea2e490a6e7ad0e989f04`；其它专题保留各自基线，本次不是全目录同步。

## 这是什么

`agent/` 回答"扩展系统怎么运转、system prompt 怎么拼、agent loop 怎么跑"；`integration/` 回答"别的宿主怎么把 pi 接进去"。

本目录回答的是**第三个、也是历史侧重点漏掉的问题**：**pi 作为一个开源 coding harness，结构优不优秀、好不好扩充、对上面跑的 coding agent 自描述够不够。**

它不替代 `agent/` 的机制细节，而是在机制之上做评价：哪些接缝设计得好、为什么好，哪些边界是短板、对"开源吸纳新东西"意味着什么。

## 结构（五个子目录，每篇一个子议题）

每个大主题一个子目录，每个子议题一篇 MD，统一用 `codebase-design` 词汇 + 真 seam 检验 / deletion test / design-it-twice 写深。硬事实 / 解释 / 推测分开标。

| 问题 | 阅读入口 | 篇章 |
|---|---|---|
| 结构优秀不优秀、第三方好不好加能力 | [01-Architecture/](./01-Architecture/README.md) | 1.1 三层接缝 · 1.2 统一注入点 · 1.3 分发闭环 · 1.4 生命周期护栏 |
| 扩展的边界在哪、哪些能力加不了或没护栏 | [02-Boundaries/](./02-Boundaries/README.md) | 2.1 无内置沙箱 · 2.2 MCP 消费已接入、ACP 仍缺席 · 2.3 内层运行时迁至 durable · 2.4 无版本契约 |
| 它开发有没有策略和纪律 | [03-Discipline/](./03-Discipline/README.md) | 3.1 core-minimal · 3.2 一条规则 · 3.3 贡献门 · 3.4 工程规则 |
| 它有没有把自己说清楚给上面的 coding agent 听 | [04-Self-Description/](./04-Self-Description/README.md) | 4.1 system prompt 自述 · 4.2 工具 prompt 契约 · 4.3 文档随包 · 4.4 上下文分层 |
| 它为什么长成这个形状(因果、外置、摩擦差、反馈环) | [05-Design-Causality/](./05-Design-Causality/README.md) | 5.1 知识外置分层 · 5.2 形状因果 · 5.3 铺装路摩擦差 · 5.4 反馈三环 |

## 阅读路径

1. 先读 [01-Architecture/](./01-Architecture/README.md)：建立"三层接缝（真 seam 检验）+ 统一注入点（design-it-twice）+ 分发闭环 + 生命周期护栏"这个骨架
2. 再读 [02-Boundaries/](./02-Boundaries/README.md)：看清骨架的四条边界，避免高估
3. 然后读 [03-Discipline/](./03-Discipline/README.md) 和 [04-Self-Description/](./04-Self-Description/README.md)：从"怎么开发"和"怎么自述"两个角度补齐 harness 的评价
4. 最后读 [05-Design-Causality/](./05-Design-Causality/README.md)：回问一层因果——这些结构被什么逼出来、知识外置到哪层、摩擦差在哪、失败如何回写（事实全部取自 pi 源码）

## 写作定调（评价视角，区别于 agent/）

本目录是**评价文档**，不是机制文档。默认顺序：

1. `现象是什么` —— 读者 1 段内看懂"这篇在评价什么结构/行为"
2. `核心矛盾是什么` —— 至少两条互相拉扯的目标
3. `设计判断是什么` —— 评价核心：结构优不优秀、为什么；**硬事实 / 解释 / 推测分开标记**
4. `影响是什么` —— 对"开源吸纳新东西"或"作为 coding harness"意味着什么
5. `源码锚点是什么` —— 至少 2 个有效文件/函数锚点
6. `最小例证是什么` —— 一个可验证的观察信号，能证明或反驳判断

执行要求：

- 规则只在本 README 定义，不在每篇正文重复"写作规范"段落。
- **不与 `agent/` 重写机制**：引用对应篇章，只补评价。机制细节以 `agent/` 对应文档为准。
- **硬事实（能从源码核对）与评价（判断）分开**：评价要落到具体锚点，不能空谈"优秀"。
- **锚点给"为什么"**：不只列文件，要说清这个文件里的哪处设计支撑了判断。

## 与 agent/、integration/ 的边界

| 目录 | 本质 | 本目录的关系 |
|---|---|---|
| `agent/` | 机制解剖（怎么运转） | 本目录引用它，不重复 |
| `integration/` | 外部嵌入（怎么接进去） | 本目录 01 的分发闭环与其互补 |
| `extensions/` | 扩充思路（核有多小、扩充四轴、扩充套路） | 本目录评"结构/纪律"，它讲"思路"，互为表里 |
| `harness/`（本目录） | 平台评价（结构优不优秀、好不好扩展、自描述够不够） | 独立维度 |

当一篇评价需要大量复述机制时，说明它写偏了——应该引用 `agent/` 并只保留"这处设计为什么好/不好"。

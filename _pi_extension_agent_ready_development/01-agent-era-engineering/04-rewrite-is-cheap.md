# 重写便宜时的工程方法

## 问题

传统工程里，重写是最后手段：成本高、风险大，所以倾向保兼容、加适配层、小步修补。如果写实现的成本降一个量级，这套保守策略本身变成了负担：兼容层积累、历史包袱让每个新 agent 都要先理解一堆已经没人要的东西。

## 判断（本语料综合）

![垂直切片与自底向上的对比，以及每个 slice 的流程](./figures/slice-vs-bottom-up.svg)

pi-mono 的几条规则合起来表达同一个立场：**让当前代码只表达当前的意图，需要时整块重来。**

### 不保兼容

`AGENTS.md`：

> Do not preserve backward compatibility unless the user asks for it.

> Never remove or downgrade code to fix type errors from outdated deps; upgrade the dep instead.

前一条让接口随设计前进；后一条防止 agent 用「删掉功能」绕过问题（[E136](../_evidence/render.md#e136)）。

### 但删之前要问

同一份文件也写：

> Always ask before removing functionality or code that appears intentional.

这不矛盾。便宜的是**重写**，不是**无意识的删除**。agent 看不到代码为什么存在，所以「看起来是故意的」就要问人。重写被允许，是因为有人拥有这个决定（[E136](../_evidence/render.md#e136)）。

### 垂直切片代替自底向上

`packages/chord/docs/slices.md` 的 "Why slices" 说明了一次真实的失败：

> Building bottom-up made each layer guess the needs of callers that did not exist yet; L2 grew generic machinery (nodes, sinks, deliveries, publications) that nobody could follow, and was deleted.

于是改为切片：

> A **slice** is the thinnest end-to-end path through every layer a feature needs, so every API has a real caller from the first line. Later slices extend earlier code; reworking it when a real need appears is expected, guessing ahead is not.

这点对 agent 尤其关键。agent 擅长生成通用、完整的抽象层，却不知道有没有人需要。切片强制每个 API 从第一行起就有真实调用者，抽象只在真实需要出现时才长出来。「预判未来需求」被明确禁止，「真需要出现时重做」被明确允许（[E130](../_evidence/render.md#e130)）。

### 旧版只当灵感

`process.md` 的 Change 一节要求先看已有的东西：所在领域的指南、代码与测试；p2 展示人们实际用什么、哪里疼，然后：

> p2 (`apps/p2/plugins/`) shows what people use and what hurts; p2 is inspiration only, no code or layout carried over.

重做的时候不带走旧代码，只带走教训（[E137](../_evidence/render.md#e137)）。

### 重写的成本边界由「数据何时有价值」决定

`process.md` 与 `data.md` 对存储数据的规定：任何表、文档、`json` 列或 kind 的存储变更都必须升版本、带迁移，并有一个能打开旧 store 的回归测试（没有向下迁移，只能向前修或恢复整机备份）；「你自己的 Pi 的数据，就是你下次启动要打开的旧 store」。也就是说：**数据有人依赖之后，形状变化必须付迁移的成本**（[E137](../_evidence/render.md#e137)）。

### 删掉的东西要真的删掉

上面引文里的 L2 层是整体删除的，不是标记弃用；`slices.md` 把它记为一次被证伪的路线，留作后来者的负知识。

### 不要手搓已有的机制

重写便宜，也容易让 agent 重复造轮子。所以规则里有「Check how sibling implementations handle the same concern」，`process.md` 有：

> Complete and solid, also when small: no stubs, no TODOs, no hidden caps, no O(n) walk where an index or a keyed read exists [...]. Chord's primitives (lists, follows, queries, registries, admission), never a hand-made one.

重写自由与「复用既有机制」是同时成立的（[E137](../_evidence/render.md#e137)）。

![存储数据迁移规则（升版本、迁移、旧库回归测试）与动作的三种许可](./figures/rewrite-economics.svg)

## 对扩展仓作者

- 在你的 `AGENTS.md` 里明写：你是否保兼容，到哪个版本之前可以随意改形状。
- 要求 agent 先找邻居实现，再给修法。
- 新功能用最薄的端到端路径做起，禁止「先把整层抽象搭好」。
- 旧版只留作参考，新版不继承文件布局。
- 对「看起来故意」的代码，规定必须先问。

## 限度

- 「不保兼容」是 pi-mono 的选择；有外部用户的扩展，需要自己决定兼容窗口。pi 的 `CHANGELOG.md` 的 Breaking Changes 栏就是这种选择的公开记录。
- 切片流程里点名了具体的模型和评审者，那是团队当时的配置，不是方法本身。
- 本页的数据边界与「不手搓原语」引自本基线的 `process.md`；基线之前（`v1.8.0`）的表述是「首次长期部署前原地改、之后迁移」与「Never build the primitive by hand inside your plugin」，不是同一句。

# 问题：Pi 里有没有类似 DSH「Creator 模式」的自扩展底座与实践？

## 背景

读 DSH 的 `/Users/bowhead/deepseek-harness/_faq_on_digested/03_preset-modes-specialty/04-creator-mode.md` 时，一个很突出的体验差异是：DSH 专门提供了一个面向“改造宿主自身”的 **Creator 模式（preset ID `cordis`）**。它表面上相对 Standard 仅改了 5 处 YAML（`persona.prefix` 末尾加 1 句 53 字节、`excludedSkills` 屏蔽日常消费推荐卡片、省略 `tool-document`、放开 `tool-plugin-market`、绑定独立入口），背后却挂着一套四层渐进披露的知识与控制底座：

1. **L1 Host 隐形上下文**（`harness-dev-context`）：把易变的 checkout 路径与 Web URL 拆入动态 runtime context，保住 system prompt KV-Cache；
2. **L2 随包按需技能**（`dsh-doc` + `dsh-upgrade-plugin`）：17 篇 `references` + 2 套完整脚手架模板，明确查证顺序并规避桌面端 `app.asar` 陷阱；
3. **L3 编译期 AST 契约目录 + 活体只读探查**（`cordis_inspect`）：Host/Client 两端 10 个 Provider（139 个 Host Service、107 个 Host Event、152 个 UI Slot、活体 Config/Tool/Theme），受 CI freshness 门禁防漂移；
4. **L4 事务落盘与强审批闭环**（`plugin_manager` + 后台 `validateGeneratedBundle()`）：8 种操作每次强制单次 `danger-full-access` 提权审批，安装后返回权威 `application` 状态（`applied` / `restart-required` / `overridden` / `failed`）。

因为 harness 把上下文地图、活体契约、热加载和验收回执都铺好了，让 Agent 给 DSH 写插件门槛很低、准确率高。

反过来问 Pi 这边：

- Pi 现有 FAQ 里，[`04_root_entry_doc_design/`](../04_root_entry_doc_design/answer.md) 与 [`05_root_entry_doc_navigation/`](../05_root_entry_doc_navigation/answer.md) 讲了 `<docs>` 地图，[`10_getting_started_first_extension/`](../10_getting_started_first_extension/answer.md) 讲了人怎么写第一个扩展，[`07_pi_usage_scenarios/`](../07_pi_usage_scenarios/06_field_usage.md) 零散提了社区自扩展；但**始终没有一篇把“让 Agent 准确开发 Pi 插件自身”当核心议题，拿来和 DSH Creator 正面拆解对照**。
- 更关键的是，Pi 在仓库里其实同时存在两代架构：传统的 **Pi CLI（`packages/coding-agent`）** 与新一代应用 **Pi Roam（`apps/roam`）**。它们对“宿主自开发”的解法差异极大，不放到同一张表里看很容易误判 Pi 的上限与短板。

## 要回答的问题

1. **Pi CLI 有没有独立的 Creator 模式？** 它用什么原生机制支撑“直接让 Pi 给自己写扩展”？
2. **Pi 新一代应用 Pi Roam（`apps/roam`）演进出了什么？** 为什么说它的「Developing Pi Roam in Pi Roam」已经最接近 DSH Creator 闭环？
3. **DSH Creator vs Pi CLI vs Pi Roam（`apps/roam`）逐层对照**：知识地图、活体自省、热应用回执、安全闸门四条轴上，各自的强项与缺口在哪里？
4. **Pi 社区沉淀了哪些近似实践？** 如果想在 Pi CLI 上补齐接近 DSH Creator 的开发准确度与闭环体验，最省力的 DIY 三件套是什么？
5. **从「AX（Agent Experience）」视角看**，Pi 仓库里有没有围绕 Agent 消费体验、防盲猜与缓存友好的专门设计？

## 证据边界

- **Pi 侧**：全部运行时与源码主张均核验至统一研究基线（见 [`../README.md`](../README.md) 与 [`_evidence/render.md`](../_evidence/render.md)），本专题登记 `[E214]`–`[E229]` 锚定 `packages/coding-agent`、`apps/roam`、`packages/chord`、`packages/codemode` 与 `packages/durable` 一手源码与文档。
- **DSH 侧**：仅引用 `/Users/bowhead/deepseek-harness/_faq_on_digested/03_preset-modes-specialty/04-creator-mode.md` 的已核实结论，不在本仓重复取证。
- **社区侧**：综合 [`07_pi_usage_scenarios/06_field_usage.md`](../07_pi_usage_scenarios/06_field_usage.md) 已收录的一手博客/仓库与开源社区扩展技能实践；外部仓库为快照参考，不写入本仓 tag 级 `_evidence/claims.json`。

## 阅读顺序

1. [`answer.md`](answer.md)：核心判断、Pi 两代机制拆解、三方对照表、社区实践与 Pi CLI 补齐配方。
2. [`research.md`](research.md)：逐条主张的 `[E214]`–`[E223]` 证据账本与证据薄弱处。

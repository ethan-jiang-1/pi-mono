# 03-Memory: 上下文管理与记忆压缩

## 先说你一定会踩的坑

长对话工程里最容易混淆的两件事：一是把「上下文窗口裁剪」和「持久化存储删改」当成一回事；二是把 `coding-agent` 单机交互树（含分支摘要、JSONL v3）与 `packages/durable` 持久事务内核（Record + Document + 5 后端）混为一谈。两者共用「控预算 → 寻切点 → 写摘要 → 读时折叠」的窗口心智，但存储结构、触发点与失败语义完全独立。

![03-Memory 全景：估算、压缩与双栈会话存储](figures/memory-overview.svg)

## 三句话带走全局分工

- **窗口内闭环服务有限上下文**：`3.3` 双层估算回答「何时超限」，`3.1` Compaction 在不删旧历史的前提下追加摘要边界，`3.2` Branch Summary 在树回跳时把废弃分支桥接回主路径。
- **应用层与持久层严格分栈**：CLI/TUI/SDK 走 `coding-agent` 的单文件 JSONL v3 `SessionManager`（`3.4`）；需要跨重启任务恢复与多客户端同步的宿主走 `packages/durable/src/session/`（`3.5`）。
- **读时投影而非原地删改**：无论哪套栈，历史记录都是不可变追加的；上下文缩小发生在 `buildSessionContext()` / `deriveContext()` 读取投影阶段。

> 想按问题直达某篇专题或核对与 `02-Runtime` 的耦合点？继续往下看 **深水区**。

---

## 深水区：文件索引、问题链与 Runtime 耦合

本节拆解 pi-mono 如何在有限的 LLM context window 内管理日益增长的对话历史。五篇文档覆盖从"什么时候该压缩"到"压缩什么"到"怎么算 token"到"coding-agent 树形会话"再到"`packages/durable` 持久会话存储"的完整链路。

### 文件索引

| 文件 | 标题 | 核心关注点 |
|------|------|-----------|
| 3.1 | Compaction | 自动压缩的决策、分割、摘要生成、分回合处理与 durable 阻塞阈值失败语义 |
| 3.2 | Branch Summary | 分支导航时的自动摘要生成、`collectEntriesForBranchSummary` 与 `/tree` 边界 |
| 3.3 | Token Estimation | 双层 token 估算策略（provider 上报 + `chars/4` 启发式） |
| 3.4 | Session Tree | coding-agent `SessionManager` 的 JSONL v3 树形会话结构、分叉、导航与上下文重建 |
| 3.5 | Session v4（pi-durable Session） | `packages/durable/src/session/`（7 文件）的事务/文档/group-commit 架构、5 种存储后端与 SQLite schema v3 |

### 核心问题链

```
上下文什么时候满了？
  → 3.3 (Token Estimation: estimateContextTokens / shouldCompact)

满了怎么裁？
  → 3.1 (Compaction: findCutPoint → prepareCompaction → compact)

裁完后模型还懂上下文吗？
  → 3.1 (SUMMARIZATION_PROMPT 结构化格式)
  → 3.4 (SessionManager.buildSessionContext 中 compaction 边界的处理)

用户切换分支后怎么让模型知道"刚才发生了什么"？
  → 3.2 (Branch Summary: collectEntriesForBranchSummary → generateBranchSummary)

整个对话历史究竟怎么存的，两套存储怎么分工？
  → 3.4 (coding-agent SessionManager: append-only JSONL v3 树 + 内存 leafId)
  → 3.5 (packages/durable Session: 4 类 record + 文档 incarnation + 5 种存储后端)
```

### 与 Runtime 的关系

Memory 系统与 02-Runtime 紧密耦合：

- **Compaction 决策时机：** `AgentSession` 在 `agent_end` 后、prompt 提交前及 between-turn `prepareNextTurnWithContext` 中检查是否需要 auto-compaction；`packages/durable` 则由 `CompactionTask` 在阻塞阈值路径上调度。
- **transformContext 钩子：** Runtime 的 `AgentLoopConfig.transformContext` 是另一个上下文裁剪的插入点（AgentMessage 级别，在 LLM 转换之前）。
- **两套会话体系：** 应用层 CLI/TUI/SDK 由 `packages/coding-agent/src/core/session-manager.ts`（3.4）承载；独立持久运行时由 `packages/durable/src/session/`（3.5）承载。

---

## 版本史

<!-- archive -->
- **v0.75.3 → v0.86.1**：早期 `packages/agent/src/harness/session/` 曾演进出 v4 lane-based 存储并一度替代 3.4 中的旧 agent 侧树模型。
- **v1.0.0 → v1.10.0**：`packages/agent/src/harness/` 整体删除；coding-agent 的 `core/compaction/` 与 `SessionManager` 成为唯一应用层实现；持久会话独立沉淀为 `packages/durable/src/session/`（7 文件、5 种存储后端、SQLite schema v3）。
<!-- /archive -->

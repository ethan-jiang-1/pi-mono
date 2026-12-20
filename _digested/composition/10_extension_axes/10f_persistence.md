# 10f. 轴 6：会话内与分支持久化

扩展状态如果只放内存变量，一遇 `/compact`、`/reload` 或 `--resume` 就归零；如果直接塞进对话消息，又会白白烧掉 LLM token 甚至污染分支历史。轴 6 解决的正是**“状态跟着会话分支存活，但不进模型上下文”**。

- **两类零 prompt token 持久化入口**：`pi.appendEntry(customType, data)` 存 `CustomEntry`（如 plan-mode 进度、`codemode-store`），`pi.appendUsage()` 存 `UsageEntry` 汇总外部费用。
- **重建时扫 `getBranch()` 而非 `getEntries()`**：确保 `/tree` 切分支和 `/fork` 时各自只看到本分支的状态，并在 `session_start` 与 `session_tree` 同步恢复。
- **`/new` 不继承分支状态**：跨完全独立会话交接或需要人机共编辑的数据，仍应落盘到 Markdown 文件（如 `TODO.md` / `PROGRESS.md`）。

## 用户问题

Agent 运行在树形会话文件（JSONL）里。如果扩展维护了内部状态（例如计划模式的待办进度、`codemode` 的 `store()` 键值或外部子代理调用的 token 费用），怎样让这些状态在 `/compact`、`/reload`、`/tree` 分支导航、`/fork` 和 `--resume` / `-c` 恢复后不丢失，又不污染发给 LLM 的上下文？

## 是什么

`ExtensionAPI` 提供两类写入会话树且**不发给 LLM** 的持久化接口（定义于 `packages/coding-agent/src/core/extensions/types.ts` 与 `packages/coding-agent/src/core/session-manager.ts`）：

1. **`pi.appendEntry(customType, data?)`**：向当前会话分支追加一条 `CustomEntry`（`{ type: "custom", customType, data, id, parentId, timestamp }`）。`buildSessionContext` 会忽略它，因此不占用模型输入 token。
2. **`pi.appendUsage(record)`**：向当前会话追加一条 `UsageEntry`（`{ type: "usage", kind, provider, model, usage, note? }`），用于记录会话消息本身未携带的模型消耗（例如子代理独立会话或外部模型调用），汇总进 `/session` 和 footer 总费用而不进入模型上下文。

此外，若扩展需要把状态同时展示给模型或作为用户可见卡片，可用 `pi.sendMessage({ customType, content, display, details })` 写入 `CustomMessageEntry`，或用 `pi.setSessionName()` / `pi.setLabel()` 管理会话与节点元数据。

## 典型模式：写入并在 `session_start` / `session_tree` 重建

注意两点关键细节：
- `CustomEntry` 的字段是 `entry.type === "custom"` 和 `entry.customType`（不是 `type === "extension"` / `namespace`）。
- 推荐读取 **`ctx.sessionManager.getBranch()`**（当前活动分支路径），而不是 `getEntries()`（整棵树包含其他分支），这样 `/tree` 切分支或 `/fork` 时每个分支都能准确看到本分支自己的状态。

```typescript
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

interface TrackerState {
    step: string;
    timestamp: number;
}

export default function (pi: ExtensionAPI) {
    let latest: TrackerState | undefined;

    function restore(ctx: ExtensionContext) {
        latest = undefined;
        for (const entry of ctx.sessionManager.getBranch()) {
            if (entry.type === "custom" && entry.customType === "my-tracker") {
                latest = entry.data as TrackerState;
            }
        }
        if (latest && ctx.hasUI) {
            ctx.ui.notify(`Current step: ${latest.step}`, "info");
        }
    }

    pi.registerCommand("progress", {
        description: "Record current progress on this session branch",
        handler: async (args, ctx) => {
            const data: TrackerState = { step: args.trim(), timestamp: Date.now() };
            latest = data;
            pi.appendEntry("my-tracker", data);
            ctx.ui.notify(`Saved step: ${data.step}`, "info");
        },
    });

    pi.on("session_start", (_event, ctx) => restore(ctx));
    pi.on("session_tree", (_event, ctx) => restore(ctx));
}
```

## 生存边界：什么情况下存活，什么情况下不存活

| 操作 | `appendEntry` 状态是否保留 | 说明 |
|---|---|---|
| `/compact`（自动或手动压缩） | **保留** | 压缩只总结消息，不删除会话文件中的 `custom` entry |
| `/reload`（热重载扩展） | **保留** | 重载后触发 `session_start`（`reason: "reload"`），扫 `getBranch()` 恢复 |
| `pi -c` / `pi -r`（恢复同一会话） | **保留** | 触发 `session_start`（`reason: "resume"`），从 JSONL 重放恢复 |
| `/fork` 与 `/tree`（分叉与分支导航） | **按分支保留** | 每条分支只看到本分支路径上的 `custom` entry |
| `/new`（新建全新会话文件） | **不继承** | `/new` 开启独立会话文件；若需跨完全独立会话共享，请写磁盘文件（如 `TODO.md`、`PROGRESS.md` 或扩展自有数据文件） |

## 和磁盘文件（`TODO.md` / `PROGRESS.md`）的分工

| 维度 | `pi.appendEntry()` | 磁盘 Markdown 文件 |
|---|---|---|
| 存储位置 | 当前会话 JSONL 文件 | 工作区或项目磁盘文件 |
| 读写者 | 扩展代码 | 人、agent、git 与其他工具共同读写 |
| 分支感知 | 天然随 `/tree` 与 `/fork` 隔离 | 工作区共享一份文件，不随会话分支自动切换 |
| 跨独立会话（`/new` 后） | 否（属于当前会话树） | 是（留在磁盘上，新会话可直接 `read`） |
| 抗 compaction | 是 | 是（但需模型重新 `read` 才能进入上下文） |

**选择判据**：属于某条会话分支的机器状态（plan-mode 步骤状态、`codemode-store`、路由阶段）用 `appendEntry`；需要人和 agent 共同编辑、git 版本化或跨 `/new` 会话交接的资料用磁盘文件（见 [9_session_and_file_ui.md](../9_session_and_file_ui.md)）。

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`appendEntry`、`appendUsage`、`setSessionName`、`setLabel`
- `packages/coding-agent/src/core/session-manager.ts`：`CustomEntry`、`UsageEntry`、`getBranch()`
- `packages/coding-agent/docs/extensions.md`：[State Management](../../../packages/coding-agent/docs/extensions.md#state-management)
- `packages/coding-agent/examples/extensions/plan-mode/index.ts`：`appendEntry` + `session_start` 重建实现
- `extensions/02-Expansion/2.4_persistence.md`：持久化扩充轴分析

## 最小例证

**例证 1（分支与压缩存活）**：在会话中执行 `/progress step1`，经历自动 `/compact` 后退出，再用 `pi -c` 恢复——`session_start` 扫描 `ctx.sessionManager.getBranch()` 仍能读到 `customType === "my-tracker"` 的 `"step1"`，且该条目从未占用 LLM prompt token。

**例证 2（`codemode` 内置使用同一机制）**：`codemode` 脚本调用 `store(key, value)` 成功退出时，Pi 会自动追加一条 `customType: "codemode-store"` 的 `CustomEntry`，因此不同分支与恢复后的会话各自保持独立的脚本状态。

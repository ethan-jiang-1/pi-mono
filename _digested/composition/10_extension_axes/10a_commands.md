# 10a. 轴 1：注册命令

在用户视角里，`prompts/*.md` 和 `pi.registerCommand()` 注册出来的都是 `/命令`。两难在于：**什么时候写几行 Markdown 模板就够，什么时候值得维护一段 TypeScript 命令处理器**？一旦需要在执行前做 I/O、参数补全、UI 确认或切换会话，文本模板就到头了。

- **只需要“给 agent 一段初始提示” → prompt template**：展开后直接进入 `input` 与 agent 循环。
- **需要运行期逻辑、动态补全或会话控制 → `pi.registerCommand()`**：`handler` 拿到更宽的 `ExtensionCommandContext`（含 `newSession`/`fork`/`navigateTree`/`switchSession`/`reload`）。
- **命令是单文件多轴最常见的入口**：配合 `pi.exec`、`pi.setActiveTools`、`ctx.ui.notify` 与 `appendEntry` 即可串起完整交互工作流。

## 用户问题

`/pr`、`/is`、`/wr` 这些 slash 命令是 prompt template 提供的。但如果模板文本不能满足需求（比如需要在 TUI 显示组件、发网络请求、读写会话文件或动态补全参数），怎么注册一个带运行时行为的命令？

## 是什么

`pi.registerCommand(name, options)` 在 Pi 会话中注册一个 `/命令`（定义于 `packages/coding-agent/src/core/extensions/types.ts`）：

```typescript
pi.registerCommand("hello", {
    description: "Say hello",
    handler: async (args, ctx) => {
        ctx.ui.notify(`Hello, ${args || "world"}!`, "info");
    },
});
```

使用时在对话里输入 `/hello friend` → TUI 通知 `"Hello, friend!"`。

## 和 prompt template 的区别

| 维度 | Prompt template (`prompts/*.md`) | Extension 命令 (`pi.registerCommand`) |
|---|---|---|
| 调用方式 | `/命令名 <参数>` | `/命令名 <参数>`（用户无差别） |
| 实现方式 | 展开为一段文本作为用户输入交给 agent | 运行一段 TypeScript 异步代码 |
| 能做的事 | 只能提供提示词文本 | 可以挂钩子、执行命令、发网络请求、操作 UI、管理会话 |
| 参数传递 | `$1`、`$@`、`$ARGUMENTS`、`${1:-default}` 替换 | `handler(args, ctx)` 接收原始字符串，支持 `getArgumentCompletions` |
| 触发时机 | 展开后进入 `input` 事件与 agent 循环 | 直接由命令分发器异步执行 |

**选择判据**：如果命令只需要“告诉 agent 做什么”，用 prompt template。如果命令需要在运行前做 I/O、校验、UI 交互或会话操作，用 extension。

## 参数与 `ExtensionCommandContext`

`registerCommand` 的 `options` 支持 `description`、`getArgumentCompletions` 与 `handler`；其 `ctx` 是比普通 `ExtensionContext` 更宽的 `ExtensionCommandContext`（允许在用户主动触发的命令里执行会话级操作）：

```typescript
pi.registerCommand("greet", {
    description: "Greet someone with a custom message",
    getArgumentCompletions: (prefix) => {
        const names = ["alice", "bob"].filter((n) => n.startsWith(prefix));
        return names.map((n) => ({ value: n, label: n }));
    },
    handler: async (args, ctx) => {
        // args = 用户在 /greet 后面输入的全部文本
        // ctx.cwd / ctx.mode / ctx.hasUI / ctx.ui
        // ctx.sessionManager / ctx.waitForIdle()
        // ctx.newSession() / ctx.fork() / ctx.navigateTree() / ctx.switchSession() / ctx.reload()
        ctx.ui.notify(`Hi ${args || "there"}`, "info");
    },
});
```

## 常见模式

### 模式 1：命令 + `pi.exec` + UI 通知

```typescript
pi.registerCommand("check", {
    description: "Check if working directory is clean",
    handler: async (_args, ctx) => {
        const result = await pi.exec("git", ["status", "--porcelain"]);
        if (result.stdout.trim()) {
            ctx.ui.notify("Dirty: uncommitted changes", "warning");
        } else {
            ctx.ui.notify("Clean!", "info");
        }
    },
});
```

### 模式 2：命令 + 切换工具集 + 事件组合（同一扩展）

```typescript
export default function (pi: ExtensionAPI) {
    let focusMode = false;

    pi.registerCommand("focus", {
        description: "Toggle focus mode (read-only)",
        handler: async (_args, ctx) => {
            focusMode = !focusMode;
            pi.setActiveTools(focusMode ? ["read", "grep", "find", "ls"] : ["read", "bash", "edit", "write"]);
            ctx.ui.notify(focusMode ? "Focus mode ON" : "Focus mode OFF", "info");
        },
    });

    pi.on("before_agent_start", async (event) => {
        if (!focusMode) return;
        return {
            systemPrompt: `${event.systemPrompt}\n\nFocus mode is active: read-only analysis only.`,
        };
    });
}
```

### 模式 3：命令 + 会话持久化

参见 [10f_persistence.md](10f_persistence.md)——例如 `.pi/extensions/import-repro.ts` 通过 `/ir` 导入外部会话并调用 `ctx.switchSession()` 切换过去。

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`RegisteredCommand`、`ExtensionCommandContext`、`registerCommand`
- `packages/coding-agent/docs/extensions.md`：`pi.registerCommand(name, options)`
- `.pi/extensions/import-repro.ts`、`.pi/extensions/redraws.ts`：仓库内实际扩展命令

## 最小例证

**例证 1（10 行注册一条命令）**：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
    pi.registerCommand("hello", {
        description: "Say hello",
        handler: async (args, ctx) => {
            ctx.ui.notify(`Hello, ${args || "world"}!`, "info");
        },
    });
}
```

放在 `.pi/extensions/hello.ts`（需项目 trust）→ 启动 pi 或 `/reload` → 输入 `/hello world`。

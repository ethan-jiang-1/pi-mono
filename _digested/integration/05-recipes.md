# 05 Recipes：按产品形态选接法

同样是嵌入 pi-mono，Web 桌面应用、CI 脚本、多仓库 Supervisor、IDE 插件和 Python 后端要面对的进程隔离、权限拦截、关机顺序完全不同。**直接照抄另一类形态的接线代码，通常会同时错配事件通道与生命周期。**

下面先复用高阶装配图对齐关键注入与扩展挂载差异，再用速查表直接跳到你的产品配方。

![高阶宿主装配：多会话生命周期、注入点与内置扩展差异](figures/integration-advanced-lifecycle.svg)

## 先记住四条核心判断

- **选进程模型优先于选语法糖**：Node/Bun 同进程交互（Web 后端 / Electron / IDE）用 Track 1 SDK；隔离、多仓库守护、CI 或跨语言统一用 RPC 子进程。
- **工具参数 schema 不要再从 `pi-ai` 导入 `Type`**：请直接从 `"typebox"` 或 `"@earendil-works/pi-schema"` 导入。
- **非 JS 实现 RPC 客户端只认 LF (`\n`)**： Python 必须开二进制管道用 `stdout.readline()`，绝不用 `str.splitlines()`（会被 `U+2028`/`U+2029` 切碎 JSON）。
- **退出时先走有序关机**：SDK 调 `session.dispose()` / `await runtime.dispose()`，RPC 调 `await client.stop()` 或关闭 stdin，确保进行中的 OAuth 凭证刷新落盘。

### 五类产品形态速查地图

| 产品形态 | 推荐接法 | 核心入口 | 关键防坑点 |
|---|---|---|---|
| **Recipe 1：Web / 桌面 App** | Track 1 SDK + 自建 IPC / WS / HTTP | `createAgentSession()` + `tool_call` hook | 前端断连用 `session.messages` / `state` 重建；单面板切换用 `AgentSessionRuntime` |
| **Recipe 2：CLI / CI Pipeline** | `RpcClient` 或 `pi --mode json` | `promptAndWait(msg, undefined, timeout)` | 默认 60s/30s 超时需显式放宽；优先调 `getLastAssistantText()` |
| **Recipe 3：本地后台 Supervisor** | 每仓库独立 RPC 子进程 | `RpcClient` + `waitForIdle()` | 异常退出会 reject pending 请求；按 `disposition !== "handled"` 再等 idle |
| **Recipe 4：IDE 插件** | Track 1 SDK 共享扩展进程 | `createAgentSession({ cwd: workspaceRoot })` | 在 `subscriptions` 注册 `unsubscribe()` 与 `dispose()`；`tool_execution_end` 接 Diff |
| **Recipe 5：Python / Go / Rust** | RPC 子进程 + LF-only 二进制管道 | `pi --mode rpc` stdin/stdout | 关闭 stdin 有序退出；远程执行或多进程请直接评估 Track 2 |

---

## 深水区：五个可落地配方、对比矩阵与常见陷阱

代码示例中的 API 均对照 `@earendil-works/pi-coding-agent`（SDK / RPC）与 `@earendil-works/pi-ai` 源码核对。若你的产品需要崩溃可恢复的长任务、SSH 远程工作区或多进程插件化 Web/TUI，请在评估下方 Track 1 方案的同时对照 Track 2（[`07-chord-and-facets.md`](07-chord-and-facets.md) 与 [`../architecture-next/durable-and-storage.md`](../architecture-next/durable-and-storage.md)）。

## 这张表解决什么问题

不同产品形态对 agent runtime 的需求完全不同：Web/桌面应用需要后端包装，CI 需要一次性执行与超时控制，后台 supervisor 需要进程隔离，IDE 插件需要深度进程内嵌入，非 JS 后端需要跨语言协议。本文给每种形态一个最小可落地方案。

## Recipe 1：Web / 桌面 App（Electron / Tauri / 自建 Node server）

### 场景

桌面或 Web 应用内置 AI coding 助手面板：用户输入 prompt，实时看流式文本和工具卡片，可弹窗确认敏感工具调用。

### 推荐接法

**Track 1 SDK in-process + 自建传输层（IPC / WebSocket / HTTP）**

```text
+-----------------------------------------+
| 前端 (React / Vue / Svelte)             |
|   - 聊天面板 / 工具卡片 / 权限弹窗       |
+--------------------+--------------------+
                     | IPC / WebSocket / HTTP
+--------------------+--------------------+
| 后端 (Node / Bun - 主进程或服务进程)     |
|   - createAgentSession() / Runtime      |
|   - session.subscribe() -> 推给前端     |
|   - 前端命令 -> session.prompt()        |
+-----------------------------------------+
```

### 核心代码（后端）

```ts
import { getBuiltinModel } from "@earendil-works/pi-ai/providers/all";
import { createAgentSession, DefaultResourceLoader, type ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox"; // 注意：v1.5.0 起不要从 @earendil-works/pi-ai 导入 Type；也可用 @earendil-works/pi-schema

// 可选：定义业务自定义工具（支持 outputSchema 供 codemode 等程序化调用）
const deployPreviewTool: ToolDefinition = {
  name: "deploy_preview",
  label: "Deploy Preview",
  description: "Trigger a preview deployment for a branch",
  parameters: Type.Object({ branch: Type.String() }),
  execute: async (_toolCallId, params) => ({
    content: [{ type: "text", text: `Preview queued for ${params.branch}` }],
    details: { branch: params.branch },
  }),
};

// 可选：通过内联扩展实现交互式权限审批
const loader = new DefaultResourceLoader({
  cwd: projectPath,
  extensionFactories: [
    (pi) => {
      pi.on("tool_call", async (event) => {
        if (event.toolName === "bash") {
          const ok = await askFrontendPermission(event.input);
          if (!ok) return { block: true, reason: "Denied by user" };
        }
      });
    },
  ],
});
await loader.reload();

const { session } = await createAgentSession({
  cwd: projectPath,
  model: getBuiltinModel("anthropic", "claude-sonnet-4-6"),
  resourceLoader: loader,
  customTools: [deployPreviewTool],
});
await session.bindExtensions({});

// 事件 -> 前端（subscribe 返回取消函数）
const unsubscribe = session.subscribe((event) => {
  sendToRenderer(event);
});

onRendererMessage("prompt", async (text: string) => {
  await session.prompt(text);
});

onRendererMessage("abort", async () => {
  await session.abort();
});

// 清理
function shutdown() {
  unsubscribe();
  session.dispose();
}
```

### 关键点

- **工具 schema 导入**：v1.5.0 起 `@earendil-works/pi-ai` 不再 re-export TypeBox（`Type` / `Static`），且移除了 `typebox` 依赖。自定义工具请使用 `import { Type } from "typebox"` 或 `@earendil-works/pi-schema`（`obj`/`str`/`num`）。
- **权限弹窗**：在 `AgentSession` 上通过内联扩展的 `tool_call` 事件拦截最直接（若直接使用低层 `pi-agent-core` `Agent`，则用 `AgentLoopConfig.beforeToolCall`）。
- **多会话与切换**：多用户/多项目用多个 `AgentSession` 实例；单面板内需要 `/new`、`/fork`、`/resume` 切换会话时，用 `createAgentSessionRuntime`（见 [`03-runtime-api.md`](03-runtime-api.md)）。
- **断连恢复**：前端重建时用只读 getter `session.messages` 与 `session.state` 同步历史与状态，用 `session.getSessionStats()` 获取用量统计。

## Recipe 2：CLI 脚本 / CI Pipeline

### 场景

在 CI 中跑 pi-mono 做自动代码审查、修复或检查。只需要结果、明确超时与退出码。

### 推荐接法

**TypeScript `RpcClient`（推荐）或 `pi --mode json` / RPC 子进程**

如果是一次性无交互批处理，直接用 `pi --mode json "review this PR"` 即可流式输出 JSONL 并自动退出；如果需要多轮命令控制与细粒度超时，使用包根导出的 `RpcClient`：

```ts
import { RpcClient } from "@earendil-works/pi-coding-agent";

const client = new RpcClient({
  cwd: "/path/to/repo",
  provider: "anthropic",
  model: "claude-sonnet-4-6",
});

await client.start(); // spawn `node <cliPath> --mode rpc ...`

const unsubscribe = client.onEvent((event) => {
  // RpcClient.onEvent 直接接收顶层 JsonAgentSessionEvent
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
});

try {
  // prompt() 仅发送并返回 PromptDisposition；promptAndWait() 收集事件直到 agent_settled
  await client.promptAndWait("review the code for security issues", undefined, 120_000);
  const text = await client.getLastAssistantText(); // 走 get_last_assistant_text 命令
  console.log("\nFinal answer length:", text?.length ?? 0);
} finally {
  unsubscribe();
  await client.stop(); // 不是 close()
}
```

### 关键点

- **超时**：`promptAndWait` / `waitForIdle` / `collectEvents` 默认 60s 超时；单条 RPC 命令响应默认 30s 超时。CI 长任务需显式传入 timeout。
- **非交互安全边界**：通过 `--tools` / `excludeTools` 收紧可用工具集合，或挂一个自动拒绝高危命令的扩展。
- **取最终结果**：优先调 `getLastAssistantText()`（或读取 `message_end` 权威消息），避免自己手工拼装 delta。
- **退出码**：由宿主基于任务校验结果决定 `process.exit(0)` 或 `1`。

## Recipe 3：本地后台任务 / Supervisor

### 场景

常驻后台进程管理多个独立的 pi-mono agent 实例，按仓库或分支分派巡检、修复任务。

### 推荐接法

**RPC 子进程（每个 agent 独立进程）+ supervisor 管理生命周期**

```ts
import { RpcClient } from "@earendil-works/pi-coding-agent";

class AgentWorker {
  private client: RpcClient;
  private started = false;
  status: "idle" | "running" = "idle";

  constructor(repoPath: string) {
    this.client = new RpcClient({
      cwd: repoPath,
      provider: "anthropic",
      model: "claude-haiku-4-5",
    });
  }

  async ensureStarted() {
    if (this.started) return;
    await this.client.start();
    this.started = true;
  }

  async runTask(prompt: string) {
    await this.ensureStarted();
    this.status = "running";
    try {
      const disposition = await this.client.prompt(prompt);
      if (disposition !== "handled") {
        await this.client.waitForIdle(5 * 60_000);
      }
    } finally {
      this.status = "idle";
    }
  }

  async shutdown() {
    if (!this.started) return;
    await this.client.stop();
    this.started = false;
  }
}

const workers = new Map<string, AgentWorker>();

async function dispatchTask(repo: string, task: string) {
  let worker = workers.get(repo);
  if (!worker) {
    worker = new AgentWorker(repo);
    workers.set(repo, worker);
  }
  if (worker.status === "idle") {
    await worker.runTask(task);
  }
}
```

### 关键点

- **进程隔离**：每个 worker 独立子进程，单个崩溃不影响其余仓库。
- **健康检查与重启**：子进程异常退出时 `RpcClient` 会把退出码/信号汇成 error 拒绝所有 pending 请求，supervisor 据此销毁并重建 worker。
- **队列控制**：通过 `setSteeringMode` / `setFollowUpMode`（`"all" | "one-at-a-time"`）控制运行中队列消费方式。

## Recipe 4：IDE 插件（VS Code / JetBrains）

### 场景

IDE 插件内置聊天侧边栏、内联编辑与 diff 预览。

### 推荐接法

**Track 1 SDK in-process（VS Code 扩展进程本身是 Node 环境）**

```ts
import * as vscode from "vscode";
import { createAgentSession } from "@earendil-works/pi-coding-agent";

export async function activate(context: vscode.ExtensionContext) {
  const { session } = await createAgentSession({
    cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd(),
    model: resolveModelFromConfig(), // 返回 pi-ai Model 对象
  });

  const unsubscribe = session.subscribe((event) => {
    if (event.type === "message_update") {
      chatPanel.applyDelta(event.assistantMessageEvent);
    }
    if (event.type === "tool_execution_end" && event.toolName === "edit") {
      diffPanel.showDiff(event.result);
    }
  });

  context.subscriptions.push(
    vscode.commands.registerCommand("pi.prompt", async () => {
      const text = await vscode.window.showInputBox({ prompt: "What should I do?" });
      if (text) await session.prompt(text);
    }),
    vscode.commands.registerCommand("pi.abort", () => session.abort()),
    {
      dispose: () => {
        unsubscribe();
        session.dispose();
      },
    },
  );
}
```

### 关键点

- **cwd**：设为 workspace 根目录，确保工具和项目级 `.pi/` 资源发现对齐。
- **权限与 Diff**：通过内联扩展 `tool_call` 接入 IDE 确认弹窗；在 `tool_execution_end` 时对接 IDE 的 DiffEditor。
- **资源释放**：在 `ExtensionContext.subscriptions` 中注册 `unsubscribe()` 与 `session.dispose()`。

## Recipe 5：非 JS/TS 语言集成（Python / Go / Rust）

### 场景

Python / Go / Rust 后端希望调用 pi-mono 执行代码分析或自动修复。

### 推荐接法

**RPC 子进程 + LF-only 二进制管道解析**

```python
import json
import subprocess


class PiAgent:
    def __init__(self, cwd=".", provider="anthropic", model="claude-sonnet-4-6"):
        # 使用二进制管道，仅按 LF (\n) 分割，避免 Unicode 行分隔符 U+2028/U+2029 破坏 JSONL 帧
        self.process = subprocess.Popen(
            ["pi", "--mode", "rpc", "--provider", provider, "--model", model],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            cwd=cwd,
        )
        self._req_id = 0

    def send(self, command: dict) -> str:
        self._req_id += 1
        req_id = f"req-{self._req_id}"
        payload = {**command, "id": req_id}
        assert self.process.stdin is not None
        self.process.stdin.write(json.dumps(payload).encode("utf-8") + b"\n")
        self.process.stdin.flush()
        return req_id

    def read_record(self) -> dict | None:
        assert self.process.stdout is not None
        raw = self.process.stdout.readline()
        if not raw:
            return None
        return json.loads(raw.decode("utf-8"))

    def prompt(self, message: str):
        # stdout 上每行都是顶层对象：
        #   - 命令应答：{"id": "...", "type": "response", "command": "prompt", "success": true, "data": {"disposition": ...}}
        #   - 会话事件：{"type": "message_update" | "tool_execution_*" | "agent_settled", ...}（无外层 event 包装）
        req_id = self.send({"type": "prompt", "message": message})
        while (record := self.read_record()) is not None:
            if record.get("type") == "response" and record.get("id") == req_id:
                if not record.get("success"):
                    raise RuntimeError(record.get("error", "prompt failed"))
                if record.get("data", {}).get("disposition") == "handled":
                    break  # 已被扩展命令/input handler 消费，不会触发 agent_settled
                continue
            yield record
            if record.get("type") == "agent_settled":
                break

    def close(self):
        # 关闭 stdin 触发有序关机，等待收尾与凭证刷新落盘
        if self.process.stdin:
            self.process.stdin.close()
        try:
            self.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.process.terminate()
            self.process.wait(timeout=5)
```

### 关键点

- **JSONL 成帧**：用二进制流按 `\n` 切分，绝不用 `str.splitlines()`（会把 `U+2028`/`U+2029` 当换行）。
- **有序关机**：关闭 stdin 触发有序退出，不要一开始就强杀，避免中断收尾或 OAuth token 写盘。
- **远程执行与多进程场景**：早期实验性的 `packages/protocol` / `packages/client` / `packages/server`（CBOR 协议）已于 v1.2.0 删除。如今需要远程工作区或多进程架构，直接评估 **Track 2**：[`@earendil-works/pi-env`](../../packages/env/README.md)（`RemoteExecutionEnv` + Rust `pi-env` daemon，跨 SSH/relay 远程执行）+ [`@earendil-works/pi-durable`](../../packages/durable/README.md) + [`@earendil-works/chord`](../../packages/chord/README.md) v2（驱动 `apps/roam`）。

## 各 Recipe 对比

| Recipe | 集成方式 | 事件通道 | 权限模型 | 进程模型 |
|---|---|---|---|---|
| Web / 桌面 App | Track 1 SDK in-process | `session.subscribe` + IPC/WS | 扩展 `tool_call` hook + 前端弹窗 | 主进程/后端进程内 |
| CLI / CI | Track 1 RPC（或 `--mode json`） | JSONL stdout | 收紧工具集 / 自动策略 | 子进程 |
| 后台 Supervisor | Track 1 RPC 子进程 | JSONL stdout | 扩展 hook | 每 worker 一进程 |
| IDE 插件 | Track 1 SDK in-process | `session.subscribe` | 扩展 `tool_call` + IDE 对话框 | 扩展进程内 |
| 非 JS 语言 | Track 1 RPC 子进程 | 二进制管道 JSONL stdout | 扩展 hook / `extension_ui_request` | 子进程 |

## 进阶组合

- **多 agent 协作**：Track 1 可由 supervisor 管理多个 RPC 子进程；需要可重启的父子任务编排与工具挂起等待子 agent（`SubmissionSettled` signal）时，选用 Track 2 `@earendil-works/pi-durable`。
- **Session 持久化**：Track 1 通过 `SessionManager` 读写本地 JSONL v3 文件，替换会话走 `AgentSessionRuntime`；Track 2 支持 Memory / SQLite / JSONL / IndexedDB / `StoreStorage` 五种后端。
- **自定义工具**：SDK 通过 `createAgentSession({ customTools })` 注入；RPC 子进程则将工具打包为 extension 放入全局 `~/.pi/agent/extensions/` 或项目 `.pi/extensions/`。

## 常见陷阱

1. **混淆 SDK 与 RPC 的 `prompt()` 完成语义**：SDK 中对被接受的 run，`await session.prompt()` 会等到该 run 完成（含自动重试）才 resolve，但排队或被扩展消费的调用会提前返回；RPC 中 `client.prompt()` / `{"type":"prompt"}` 在 preflight 接受后立即返回 `disposition`，非 `"handled"` 时须等待顶层 `agent_settled` 事件（`client.waitForIdle()` / `promptAndWait()`），协议里没有 `ended` 消息。
2. **在运行中盲调 `prompt()`**：session 正在 streaming 时调用 `prompt()` 必须带 `streamingBehavior: "steer" | "followUp"`，否则会报错；并发到达空闲 session 的两次 `prompt()` 也会遵循这一规则。
3. **旧版 TypeBox 导入路径**：v1.5.0 起 `@earendil-works/pi-ai` 不再导出 `Type` / `Static`，工具参数请从 `"typebox"` 或 `"@earendil-works/pi-schema"` 导入。
4. **忘记 `dispose()` / `stop()`**：RPC 子进程退出应优先关闭 stdin 或调用 `await client.stop()`；SDK 单会话调用 `session.dispose()`，`AgentSessionRuntime` 调用 `await runtime.dispose()` 以确保 OAuth 凭证刷新落盘。
5. **自定义 provider 的 `TranscriptContext`**：自定义 `StreamFunction` 接收 branded `TranscriptContext`，不能再读 `context.systemPrompt` / `context.tools`，需用 `getCurrentSystemPrompt()` / `getCurrentTools()` 从 `context.messages` 重放；扩展内调模型直接走 `ctx.modelRegistry.stream()` / `streamSimple()` / `classify()` / `generateImages()`（见 [`packages/ai/README.md`](../../packages/ai/README.md)）。
6. **崩溃日志与报障渠道**：`pi-coding-agent` 在 interactive 模式下提供 `/bug [description]`（打包脱敏后的环境/模型/扩展诊断），崩溃与终端意外断开记录写入 `<agentDir>/crashes.json`（默认 `~/.pi/agent/crashes.json`，含 `uncaught_exception`、`fatal_error` 与 v1.8.0 新增的 `terminal_lost`，见 [`packages/coding-agent/src/core/crash-log.ts`](../../packages/coding-agent/src/core/crash-log.ts)），并在下次启动时提示；自建外部 harness 的崩溃采集需自行实现。

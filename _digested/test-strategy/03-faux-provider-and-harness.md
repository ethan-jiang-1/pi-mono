# 03 — 虚拟模型驱动内核与 Agent 会话测试：faux.ts 与 harness.ts 深度解密

> **源码锚点**：
> - 官方 Faux Provider 内核：`packages/ai/src/providers/faux.ts`（736 行）
> - Agent 会话集成测试套件驱动：`packages/coding-agent/test/suite/harness.ts`（280 行）
> - 兼容/传统会话驱动：`packages/coding-agent/test/test-harness.ts`（`createHarnessWithExtensions`）
> - 核心驱动范例：`packages/coding-agent/test/test-harness.test.ts`、`packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts`

---

## 一、核心挑战：如何不靠大模型测试 Agentic Loop？

AI Agent 软件的核心复杂度不在于单次调用大模型，而在于**多轮状态机循环（Agentic Loop）**：
`接收指令 -> 组装上下文 -> 模型决策 -> 触发插件拦截 -> 物理执行工具 -> 结果格式化 -> 塞回上下文 -> 二次思考 -> 结束或重试`。

如果调用真实大模型：测试缓慢、偶发 Flaky、浪费大量 Token。
如果是粗暴地使用 `vi.fn()` 把 `agent.run()` 这一层整个 Mock 掉：测试虽然快，但**根本没有测到真实的 Agent 循环逻辑**（中间的钩子、权限门、会话持久化和状态机全被绕过了）。

Pi-mono 给出的工业级解法是：**全真宿主骨架 + 确定性虚拟模型内核（Faux Provider）+ 内存会话线缆（Harness）**。

---

## 二、解密 packages/ai/src/providers/faux.ts：736 行的虚拟模型引擎

`packages/ai/src/providers/faux.ts` 不是静态桩，而是一个在数据结构、流式事件协议与使用量估算上完整遵循 `Provider` 接口的微内核。它同时提供两种接入形态：
- **`fauxProvider(options)`**：返回显式 `FauxProviderHandle`（含 `provider`、`getModel()`、`setResponses()`、`appendResponses()`、`state`），用于基于显式 `Models` 集合的测试（如 `packages/durable` 与 `apps/roam`）；
- **`registerFauxProvider(options)`**（通过 `@earendil-works/pi-ai/compat` 导出）：基于同一个 `createFauxCore` 内核，向兼容层全局注册表注册并返回带 `unregister()` 的句柄，用于 `packages/coding-agent/test/suite/harness.ts`。

### 1. 结构化构建块辅助函数（Atomic Builders）

为了让测试用例能够像搭积木一样声明模型的预期反应，`faux.ts` 暴露了一组纯函数：

```typescript
// 构造文本块 (Text Content)
export function fauxText(text: string): TextContent {
  return { type: "text", text };
}

// 构造思考块 (Thinking Content)
export function fauxThinking(thinking: string): ThinkingContent {
  return { type: "thinking", thinking };
}

// 构造工具调用块 (Tool Call)
export function fauxToolCall(name: string, arguments_: ToolCall["arguments"], options: { id?: string } = {}): ToolCall {
  return {
    type: "toolCall",
    id: options.id ?? randomId("tool"),
    name,
    arguments: arguments_,
  };
}

// 构造完整的 Assistant 消息
export function fauxAssistantMessage(
  content: string | FauxContentBlock | FauxContentBlock[],
  options: {
    stopReason?: AssistantMessage["stopReason"];
    deferred?: DeferredHandle;
    errorMessage?: string;
    responseId?: string;
    timestamp?: number;
  } = {},
): AssistantMessage {
  return {
    role: "assistant",
    content: normalizeFauxAssistantContent(content),
    api: "faux",
    provider: "faux",
    model: "faux-1",
    usage: DEFAULT_USAGE,
    stopReason: options.stopReason ?? "stop",
    timestamp: options.timestamp ?? Date.now(),
  };
}
```

### 2. 剧本队列与动态工厂（`FauxResponseStep` & `FauxResponseFactory`）

模型在每一轮的反应不仅可以是静态 `AssistantMessage`，还可以是动态工厂函数：

```typescript
export type FauxResponseFactory = (
  context: TranscriptContext,
  options: SimpleStreamOptions | undefined,
  state: FauxProviderState,
  model: Model<string>,
) => AssistantMessage | Promise<AssistantMessage>;

export type FauxResponseStep = AssistantMessage | FauxResponseFactory;
```

这意味着在集成测试中，虚拟模型可以**直接检查宿主传来的真实 `TranscriptContext`**（系统提示词、工具变更增量、上一步工具结果），动态决定下一步是继续调用工具、返回错误还是给出最终回复。

### 3. 流式 Partial Tool-Call 参数、Prompt Cache 与 Deferred 响应仿真

`createFauxCore` 不仅按 `minTokenSize`..`maxTokenSize` 分片吐出 `thinking_delta` / `text_delta`，还补齐了三项贴近真实 Provider 的协议行为：

1. **流式 Partial Tool-Call 参数（`ToolCallArgumentsStream`）**：
   `streamWithDeltas` 在流式输出 `toolCall` 块时，将 `JSON.stringify(block.arguments)` 切分成多个 chunk，通过与真实 Provider 相同的 `ToolCallArgumentsStream` 增量解析并挂到 `partial.content[index].arguments`，逐片发射 `toolcall_delta` 事件，最后在 `toolcall_end` 给出完整参数。
   - **测试意义**：此前（v1.4 及以前）faux 一次性给出完整参数，导致任何断言“部分参数如何逐步增长”或“渲染器流式更新”的测试无法触及真实路径；如今所有 Provider（含 faux）统一走 `ToolCallArgumentsStream` 增量累积，消费者与 Durable 的 `partial-changes` 逻辑都能在离线单测中被真实覆盖。
   - **配套注意**：交互式 tool renderer 每帧最多执行一次，测试不得假设“每个 `toolcall_delta` 必触发一次渲染”。
2. **基于公共前缀的 Prompt Cache 用量估算（`withUsageEstimate`）**：
   当请求携带 `sessionId` 且 `cacheRetention !== "none"` 时，内核按消息级公共前缀长度计算 `cacheRead` 与 `cacheWrite`，使上下文缓存亲和性、增量系统提示词与压缩节省率都能用确定性数值断言。
3. **延迟响应仿真（`fetchDeferred` / `cancelDeferred`）**：
   支持配置 `deferred: { pendingFetches, pollAfterMs }`，模拟异步后台批次模型的挂起轮询与取消（`state.deferredFetchCount`、`state.cancelledDeferred`），用于验证 Durable 与 Agent 的延迟生成恢复链路。

---

## 三、解密 packages/coding-agent/test/suite/harness.ts：280 行的 Agent 循环线缆

有了虚拟模型内核，`packages/coding-agent/test/suite/harness.ts`（280 行）将其缝合进 Pi 的完整应用层 `AgentSession`：

![Pi-mono 状态机仿真内核：Faux Provider 与 Harness 驱动流](figures/03-faux-provider-state-machine.svg)

```
[Harness 测试用例]
       │
       ├── 1. 创建全真内存组件（createHarness）:
       │      ├── SessionManager.inMemory()（或传入已有 sessionManager 测 resume）
       │      ├── SettingsManager.inMemory() + AuthStorage.inMemory()
       │      ├── ModelRuntime + ExtensionRunner（真实插件生命周期分发器）
       │      └── 临时工作目录 tempDir（cleanup() 统一回收）
       │
       ├── 2. 注入 Faux Provider 剧本队列:
       │      registerFauxProvider() -> harness.setResponses([step1, step2])
       │
       ▼
[AgentSession.prompt("帮我修改代码")]
       │
       ▼ 触发全真 Agent Loop
[Pi 循环分发]
       ├─► 触发 extension.on("turn_start") / on("context")
       ├─► 触发 before_provider_request -> 请求 Faux Provider 流式输出
       │     └─► Faux Provider 逐片发射 toolcall_delta -> 吐出 step1: fauxToolCall("edit", ...)
       ├─► 触发 after_provider_response -> 触发 extension.on("tool_call") 拦截门
       ├─► 执行真实工具（操作 tempDir 内夹具文件）
       ├─► 触发 extension.on("tool_result")
       ├─► 再次调用 Faux Provider
       │     └─► Faux Provider 吐出 step2: fauxAssistantMessage("修改完成")
       └─► 触发 turn_end，全量事件收入 harness.events（可按 eventsOfType 筛选）
```

### 真实测试用例的书写体验

```typescript
// 基于 packages/coding-agent/test/suite/harness.ts
test("harness runs multi-turn tool calling deterministically", async () => {
  const harness = await createHarness();
  try {
    // 注入两轮剧本
    harness.setResponses([
      // 第 1 轮：模型决定调用 read 工具
      fauxAssistantMessage([fauxToolCall("read", { path: "test.txt" })], { stopReason: "toolUse" }),
      // 第 2 轮：模型根据读到的内容给出总结
      fauxAssistantMessage("文件内容已确认，测试通过。"),
    ]);

    // 在隔离临时目录中写入夹具文件
    writeFileSync(join(harness.tempDir, "test.txt"), "hello pi");

    // 发起指令，驱动全真循环
    await harness.session.prompt("查看 test.txt 的内容");

    // 断言宿主和插件的状态流
    expect(getAssistantTexts(harness)).toContain("文件内容已确认，测试通过。");
    expect(getToolResult(harness, "read").toolName).toBe("read");
    expect(harness.session.messages.length).toBe(4); // user, assistant(call), toolResult, assistant(summary)
  } finally {
    harness.cleanup();
  }
});
```

除 `createHarness` 外，`harness.ts` 还提供 `getMessageText`、`getUserTexts`、`getAssistantTexts`、`getToolResult` 以及无头 UI 替身 `createTestUiContext`（覆盖 `confirm`/`select`/`input`/`notify`/`setWidget` 等全部 UI 接口，默认全 no-op），使测试代码极简且零样板。

---

## 四、为什么这套架构适合 AI 时代的回归测试？

1. **零生产代码妥协（Zero Production Compromise）**：
   生产代码（`AgentSession`、`ExtensionRunner`、`Agent`）无需插入 `if (isTesting)` 分支；在宿主眼里，Faux Provider 就是标准 `Provider` 实例。
2. **毫秒级确定性执行**：
   包含多轮工具调用、扩展拦截门与会话分支持久化的完整用例在 Harness 下十几毫秒即可跑完，且流式 partial 参数、AbortSignal 中止、deferred 轮询等边缘路径全部可确定性复现。
3. **跨层复用**：
   同一套 `fauxProvider()` 内核同时驱动 `packages/coding-agent`、`packages/durable`（配合 Durable Harness 的持久化与恢复状态机，详见 [07 · durable tasks](../orchestration/07-durable-tasks.md) 与 [05-durable-state-and-recovery.md](05-durable-state-and-recovery.md)）以及 `apps/roam` 的 `/v1/testing`（`testHarness` + `testModelProvider`）。

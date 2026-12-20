# 03 · 确定性：faux provider 的表达力全表

用真实模型测 Agent 循环，慢、烧钱、还会因为服务端抖动让 CI 无缘无故翻红；但用简陋的 `mock()` 返回死字符串，又测不到增量工具参数解析、流中途取消、延迟轮询与失败重试。

Pi 的做法是在 `packages/ai/src/providers/faux.ts`（736 行）内置一个**零生产妥协的确定性假模型内核**：它实现完整 Provider 接口、复用同源的流式参数解析器，并把四类难测失败做成了一等 API。

![Model-Visible 不变量与 Faux 确定性闭环](figures/faux-deterministic-loop.svg)

**核心判断与边界**：
- **动态工厂能看真实上下文**：`FauxResponseStep` 既支持静态 `AssistantMessage`，也支持接收 `(context, streamOptions, state, model)` 的闭包，用 `state.callCount` 两行就能写多轮分支与“前 N 次失败第 N+1 次成功”。
- **工具参数流与真实 Provider 同源**：`streamWithDeltas()` 直接调用 `ToolCallArgumentsStream` 逐块生长 `partial.content[index].arguments`，UI 层和预览消费者看到的是真实增量对象而非一次性终态。
- **失败注入一等原生，但剧本全靠手写**：请求前 throw、接受后部分流加 `error`/`aborted`、`AbortSignal` 逐块取消、`deferred` 挂起/轮询/取消、队列耗尽响亮报错全部内置；代价是没有“从真实录制推导”的默认来源。
- **明确边界**：faux 绕过了各 API 适配器的请求序列化与 SSE 解析，usage 也只是估算值，不用于成本断言或协议层验证。

---

## 深水区：能力分层、失败注入全表与 Harness 接线面

## 一句话

**轨迹的另一头是模型。Pi 让模型在测试里变成一个 736 行的确定性内核（faux provider）：剧本化的响应、能读真实上下文的动态工厂、与真实 provider 同源的增量流式解析、以及完整的一族失败注入。** 本篇是 [test-strategy/03](../test-strategy/03-faux-provider-and-harness.md)（驱动机制）的姊妹篇：那篇讲“怎么驱动循环”，本篇讲“这个假模型**能表达什么、不能表达什么**”——这决定了下一篇录制回放的覆盖面。

全部符号入口：[packages/ai/src/providers/faux.ts](../../packages/ai/src/providers/faux.ts)（736 行）。

## 能力分层

### 1. 剧本：静态 step 与动态工厂

- `FauxResponseStep = AssistantMessage | FauxResponseFactory`；`setResponses()` 整体替换队列，`appendResponses()` 追加，`getPendingResponseCount()` 可断言积压。
- **工厂能读到真实上下文**：`resolveResponse()` 对函数 step 执行 `step(context, streamOptions, state, model)`，`context` 是宿主刚传来的 `TranscriptContext`。剧本可以看菜下饭——“上一步工具结果包含 X 就调工具，否则收尾”这类分支测试不需要 mock 框架，一个闭包写完。
- `FauxProviderState` 携带 `callCount`、`deferredFetchCount`、`cancelledDeferred`，工厂可按调用次数做状态机。

### 2. 流：真实分块与增量工具参数解析

`streamWithDeltas()` 按 token 尺寸把 `thinking` / `text` / `toolCall` JSON 逐块切分，推送完整的 `start` / `delta` / `end` 事件族，`tokensPerSecond` 可调节奏（由 `scheduleChunk()` 调度微任务或定时延迟）。

**工具调用参数的真实增量流**：对于 `toolCall` 块，`streamWithDeltas()` 实例化与真实 provider 完全相同的 **`ToolCallArgumentsStream`**（`packages/ai/src/utils/streaming-json.ts`），对 `JSON.stringify(block.arguments)` 的每一个分块调用 `toolArguments.append(chunk)`，实时更新 `partial.content[index].arguments` 并推送 `toolcall_delta`；流结束时再写入完整 `block.arguments` 并推送 `toolcall_end`。这意味着 UI 层、增量渲染与参数预览消费者看到的是逐步生长的真实部分对象，而不必等到 `toolcall_end` 才拿到完整参数。

### 3. 失败注入全表（录制回放视角的核心资产）

| 失败类 | faux 的表达 | 符号入口（`faux.ts`） |
|---|---|---|
| 请求前抛出（对应 DSH “pre-2xx throw”） | 工厂函数直接 throw，`queueMicrotask` 捕获 → `stopReason: "error"` 结算 | `createFauxCore` / `resolveResponse` |
| 接受后失败（“post-2xx throw”） | step 给出 `stopReason: "error"` / `"aborted"` 的结算：先推部分流，再推 `error` 事件终止 | `streamWithDeltas` |
| 用户取消 | `AbortSignal` 逐块检查（首个 chunk 前、每块之间），落 `createAbortedMessage` | `streamWithDeltas` / `createAbortedMessage` |
| 挂起 / 轮询 | `streamOptions.deferred` → `DeferredHandle`；`pendingFetches > 0` 时每次 fetch 只消耗一次配额继续挂起，`pollAfterMs` 控制可轮询时点 | `createFauxCore`（`deferredResponses`） |
| 延迟交付 / 取消延迟任务 | `fetchDeferred()` / `cancelDeferred()`；取消会记入 `state.cancelledDeferred` 供断言 | `createFauxCore`（`fetchDeferred` / `cancelDeferred`） |
| 队列耗尽 | 剧本用尽时报 `"No more faux responses queued"`（error 结算）——少写一步剧本会**响亮地失败**而不是静默错位 | `resolveResponse` |
| 注入重试 | 无一次性失败原语（通读源码未见内建 API），但 `state.callCount` 让“前 N 次失败、第 N+1 次成功”两行写完；`AgentSession` 层另有完整重试事件面（`agent-session-retry-events.test.ts`） | `FauxProviderState.callCount` |

与 DSH 的对偶：DSH 的回放器从录制推导脚本，四类“日志里推不出来”的失败（纯抛出 / 取消挂起 / 注入重试）要靠 `replay.override.json` sidecar 补。faux 把这四类全部做成了**一等 API**——代价是没有“从现实录制”的默认来源，剧本全靠作者手写。这就是 recorded / authored 两极的分工：**DSH 保真但死板，Pi 可控但需要作者想到。**

### 4. 伪装成真 Provider

`fauxProvider()` 把内核包装成标准 `Provider`：真 auth resolver、真 `stream` / `streamSimple` / `fetchDeferred` / `cancelDeferred` 面。生产代码看到的就是一个 provider 实例——**零生产妥协**（`test-strategy/03` 的核心论点，此处不重复）。usage 由 `withUsageEstimate` 按上下文估算，`promptCache` 也有内建模拟。

## 接线：harness 把它缝进全真宿主

[test/suite/harness.ts](../../packages/coding-agent/test/suite/harness.ts)（280 行）的装配面，从“测试能用什么”角度重述：

| 注入点 | 选项 / 符号 | 说明 |
|---|---|---|
| 会话 | `HarnessOptions.sessionManager` | 默认 `SessionManager.inMemory()`；**可注入磁盘会话**——注释原话 “Session to continue, for example to test a resume”。录制回放通路的关键缝（[04](04-record-replay-diy-fixture.md)） |
| 工具 | `tools` + `initialActiveToolNames` / `allowedToolNames` / `excludedToolNames` | 真 `AgentTool`（带 schema 与 `execute`），注册链全真 |
| 扩展 | `extensionFactories` | 真 `ExtensionRunner` 生命周期 |
| 断言面 | `events` / `eventsOfType` / `getToolResult` / `getAssistantTexts` | 会话事件流全量捕获 |
| 模型可见面 | `Agent` `onPayload` → `before_provider_request`（及 `onResponse` → `after_provider_response`） | **最终 provider payload 的统一截点**——DSH `request/header` pin 的 Pi 对应物 |

## 边界

- faux **不验证协议转换**：它绕过了 `packages/ai` 各 API 适配器（anthropic / openai / …）的请求序列化与 SSE 解析；那部分由各 API 层的单测覆盖（不少用真端点的 e2e，见 [test-strategy/02](../test-strategy/02-testing-tiers.md) 的分轨）。
- faux 的 usage 是估算值，不用于成本断言。
- “无一次性失败原语”是缺证归纳：通读 `packages/ai/src/providers/faux.ts` 未见内建一次性失败 API，非文档明示；`state.callCount` 惯用法可覆盖。

## 锚点表

| 主张 | 符号与文件 |
|---|---|
| 工厂读真实 `TranscriptContext` | `packages/ai/src/providers/faux.ts`（`resolveResponse`、`FauxResponseFactory`） |
| 真实分块流与增量工具参数解析 | `packages/ai/src/providers/faux.ts`（`streamWithDeltas`、`scheduleChunk`）+ `packages/ai/src/utils/streaming-json.ts`（`ToolCallArgumentsStream`） |
| error / aborted 结算出口 | `packages/ai/src/providers/faux.ts`（`createAbortedMessage`、`streamWithDeltas`） |
| 工厂 throw 捕获与队列耗尽报错 | `packages/ai/src/providers/faux.ts`（`createFauxCore`、`resolveResponse`） |
| deferred / `pendingFetches` / cancel | `packages/ai/src/providers/faux.ts`（`fetchDeferred`、`cancelDeferred`） |
| Provider 包装与估算 usage | `packages/ai/src/providers/faux.ts`（`fauxProvider`、`withUsageEstimate`） |
| harness 注入面与 payload 拦截 | `packages/coding-agent/test/suite/harness.ts`（`HarnessOptions`、`createHarness`、`onPayload`） |

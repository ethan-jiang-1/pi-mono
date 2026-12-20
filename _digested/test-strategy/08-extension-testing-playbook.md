# 08 — Pi 扩展测试实战指南：如何用 Pi 的测试哲学检验你的 Extension

写 Pi 扩展最容易滑向两种低效状态：要么每次改一行都启动真实终端敲命令、直连付费模型 API 肉眼验收；要么因为扩展调用了 `ctx.ui.confirm` / `ctx.ui.select`，在无头 CI 里缺 TTY 直接挂起，或者读写工作区留下脏文件。

Pi 的工程解法是把“测逻辑”和“测会话”拆成两级隔离断言网格，再叠加真加载与安装冒烟——**不花一分钱、不发外网请求、几十毫秒内完成从单点命令到完整 Agentic Loop 的闭环回归**。

![Pi 扩展测试金字塔与无头工作流](figures/extension-testing-playbook.svg)

**核心判断与边界**：
- **最小 Mock API 只用于纯逻辑**：L1 契约单测适合斜杠命令解析、快捷键与单点事件（1–2 ms）；一旦涉及 `tool_call` 拦截、`context` 改写或嵌套工具调用，必须升到 L2 Faux 会话集成（10–20 ms）。
- **无头 UI 替身解决 TTY 挂起**：用 `createTestUiContext` 覆写所需交互返回值，其余方法自动回退 no-op，无需启动 TUI 即可验证确认/拒绝分支。
- **仓内与外部仓的分发边界**：`test/suite/harness.ts` 不随 npm 包导出；仓内可直接相对导入，外部扩展仓需基于公开 SDK 自带这层薄封装（详见 [10 篇](10-extension-repo-test-strategy.md) 6.2 节）。
- **五条铁律不可让步**：零外网零真 key、`harness.tempDir` 隔离并在 `afterEach` 清理、覆盖扩展抛错降级、验证 `session_shutdown`/`ctx.reload()` 幂等清理、以及断言上下文注入预算。

---

## 深水区：源码锚点、两级实战模板与五大铁律

> **源码锚点**：
> - 官方轻量契约测试范例：`packages/coding-agent/test/plan-mode-extension.test.ts`
> - 官方全生命周期 Harness 测试范例：`packages/coding-agent/test/suite/harness.ts`、`packages/coding-agent/test/suite/agent-session-model-extension.test.ts`、`packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts`
> - 兼容/传统会话驱动：`packages/coding-agent/test/test-harness.ts`、`packages/coding-agent/test/test-harness.test.ts`
> - 扩展工厂与运行时接口：`packages/coding-agent/src/core/extensions/index.ts`、`packages/coding-agent/src/core/extensions/types.ts`
> - UI 上下文无头测试替身：`packages/coding-agent/test/suite/harness.ts`（`createTestUiContext`）

---

## 一、为什么扩展测试是生态质量的“生死线”？

在开发 Pi 的扩展（Extension）时，大量开发者容易陷入低效循环：
1. **纯手工回归**：写完扩展后必须启动真实终端 `pi`，手动敲入斜杠命令、输入提示词并观察控制台；
2. **测试成本昂贵**：为验证一段拦截逻辑频繁直连付费模型 API，缓慢、偶发超时且消耗额度；
3. **CI 无法落地**：扩展调用终端 UI（`ctx.ui.confirm`、`ctx.ui.select`），在无头 CI 中缺少 TTY 导致挂起；
4. **宿主污染与脏数据**：测试直接读写当前目录或修改 Git 状态，留下残留文件。

Pi-mono 在维护内置与示例扩展（`packages/coding-agent/examples/extensions/`）时沉淀了一套工程范式：
**“两级断言网格（契约单测 + 会话仿真）+ 零 Token 零网络隔离”**。

借鉴这套基建，扩展开发者可以在不花一分钱、不发外部请求、耗时几十毫秒的前提下完成工业级自动化测试。

---

## 二、模式 A：轻量级契约单元测试（Contract Mocking Pattern）

### 适用场景
- 验证自定义斜杠命令（`/my-command`）的参数解析与执行流；
- 验证快捷键（Keyboard Shortcuts）注册；
- 验证纯逻辑单点事件（如 `agent_end`、`session_shutdown`）；
- 验证状态开关与激活工具列表切换（`setActiveTools`）。
- **执行速度**：1~2 毫秒 / 用例。

### 核心思想：最小 Mock API 注入
扩展入口是一个工厂函数：`(pi: ExtensionAPI) => void | Promise<void>`。
因此可以直接注入最小 `ExtensionAPI` 测试替身，捕获注册的命令与事件处理器后在内存中直接触发。

### 实战代码模板（参考 `packages/coding-agent/test/plan-mode-extension.test.ts`）

```typescript
import { describe, expect, it, vi } from "vitest";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import myExtension from "../src/index.ts";

function setupExtensionTest() {
  const commands = new Map<string, (args: string, ctx: ExtensionContext) => Promise<void> | void>();
  const eventHandlers = new Map<string, Array<(event: unknown, ctx: ExtensionContext) => Promise<unknown>>>();

  const sendMessage = vi.fn();
  const sendUserMessage = vi.fn();
  let activeTools = ["read", "bash", "edit", "write"];

  const api = {
    registerCommand(name: string, command: { handler: (args: string, ctx: ExtensionContext) => Promise<void> | void }) {
      commands.set(name, command.handler);
    },
    on(event: string, handler: (event: unknown, ctx: ExtensionContext) => Promise<unknown>) {
      const list = eventHandlers.get(event) ?? [];
      list.push(handler);
      eventHandlers.set(event, list);
    },
    setActiveTools: vi.fn((tools: string[]) => {
      activeTools = [...tools];
    }),
    getActiveTools: vi.fn(() => [...activeTools]),
    sendMessage,
    sendUserMessage,
  } as unknown as ExtensionAPI;

  const ctx = {
    ui: {
      confirm: vi.fn(async () => true),
      select: vi.fn(async () => "option-1"),
      notify: vi.fn(),
    },
  } as unknown as ExtensionContext;

  myExtension(api);

  return { commands, eventHandlers, api, ctx, sendMessage };
}

describe("MyExtension Contract Tests", () => {
  it("registers slash command correctly and executes handler", async () => {
    const { commands, ctx, sendMessage } = setupExtensionTest();

    expect(commands.has("my-cmd")).toBe(true);
    await commands.get("my-cmd")!("foo=bar", ctx);

    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("Success") }),
    );
  });
});
```

---

## 三、模式 B：基于 Harness 的会话状态机集成测试（Harness Integration Pattern）

### 适用场景
- 扩展深度介入 **Agentic Loop**（如通过 `tool_call` 拦截模型调用、通过 `before_provider_request` 修改请求载荷或通过 `context` 改写上下文）；
- 扩展验证多轮对话中的会话持久化与历史压缩（`before_compact`）；
- 扩展通过 `registerTool` 注入自定义工具或编排嵌套工具调用（`ctx.executeTool`）。
- **执行速度**：10~20 毫秒 / 完整会话。

### 核心思想：真宿主 + Faux Provider + 真实插件挂载
按 `AGENTS.md` 规范，新套件统一使用 `packages/coding-agent/test/suite/harness.ts` 中的 `createHarness` 搭配 `@earendil-works/pi-ai` 的 `fauxAssistantMessage` / `fauxToolCall`（旧的 `packages/coding-agent/test/test-harness.ts` 另提供 `createHarnessWithExtensions` 接受简化的 `FauxResponseInput`，不含 `ToolCallArgumentsStream` 流式 partial 参数仿真）。

### 实战代码模板（基于 `packages/coding-agent/test/suite/harness.ts`）

```typescript
import { afterEach, describe, expect, it } from "vitest";
// 注意：test/suite/harness.ts 不随包导出（package.json exports 只有 `.` 与 `./rpc-entry`）。
// 仓内测试直接相对导入；外部扩展仓需用公开 SDK 自带这层薄封装（见 10 篇 6.2 节）。
import {
  createHarness,
  getAssistantTexts,
  getToolResult,
  type Harness,
} from "../../packages/coding-agent/test/suite/harness.ts";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import mySecurityGuardExtension from "../src/guard-extension.ts";

describe("Security Guard Extension Loop Test", () => {
  let harness: Harness | undefined;

  afterEach(() => {
    harness?.cleanup(); // 自动销毁临时目录、释放 Session 并注销 faux provider
  });

  it("intercepts destructive tool call deterministically", async () => {
    // 1. 拉起全真 AgentSession 并挂载扩展工厂
    harness = await createHarness({
      extensionFactories: [mySecurityGuardExtension],
    });
    await harness.session.bindExtensions({});

    // 2. 注入两轮确定性 Faux 剧本
    harness.setResponses([
      // 轮次 1：虚拟模型试图执行高危 bash 命令
      fauxAssistantMessage([fauxToolCall("bash", { command: "rm -rf /" })], { stopReason: "toolUse" }),
      // 轮次 2：被扩展拦截后，模型给出收尾回复
      fauxAssistantMessage("操作被插件策略拒绝，已终止。"),
    ]);

    // 3. 经真实入口驱动 Agent 循环
    await harness.session.prompt("帮我清理磁盘");

    // 4. 断言工具拦截结果与会话收敛状态
    const bashResult = getToolResult(harness, "bash");
    expect(bashResult.isError).toBe(true);
    expect(JSON.stringify(bashResult.content)).toContain("Blocked by security policy");
    expect(getAssistantTexts(harness)).toContain("操作被插件策略拒绝，已终止。");
  });
});
```

---

## 四、UI 与人机交互的无头测试技巧

当扩展调用交互弹窗时，不要在单测中启动 TUI。使用 `packages/coding-agent/test/suite/harness.ts` 提供的无头 UI 替身 `createTestUiContext`（仓内直接相对导入；外部扩展仓按同一 `ExtensionUIContext` 接口复制或封装）：

```typescript
import { expect, it, vi } from "vitest";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createTestUiContext } from "../../packages/coding-agent/test/suite/harness.ts";

it("handles user rejection gracefully", async () => {
  const notify = vi.fn();
  // 覆写所需交互动作，其余 UI 方法自动回退为安全 no-op
  const ui = createTestUiContext({
    confirm: async () => false,
    select: async (_title, options) => options[0],
    input: async () => "custom input text",
    notify,
  });

  const ctx = { hasUI: true, ui } as unknown as ExtensionContext;
  await myInteractiveCommand(ctx);

  expect(notify).toHaveBeenCalledWith(expect.stringContaining("Action cancelled"), expect.anything());
});
```

---

## 五、编写高品质 Pi 扩展测试的五大铁律

1. **绝对离线原则（Zero External Calls）**：
   单元测试与集成测试中严禁调用外部大模型 API 或发送真实外网请求，所有模型交互均用 Faux Provider 或本地桩替代；
2. **工作区隔离原则（Hermetic Tempdir）**：
   涉及文件读写时必须在 `harness.tempDir` 内操作并在 `afterEach` 调用 `harness.cleanup()` 销毁，绝不污染代码库工作区；
3. **测试错误边界（Error Resilience）**：
   编写包含异常抛出的用例，验证扩展内部出错时宿主会话能否优雅降级而不是崩溃；
4. **生命周期收敛验证（Lifecycle Cleanup）**：
   若扩展启动了定时器、子进程或连接，必须监听 `session_shutdown` 做幂等清理，并在测试中验证资源归还与 `ctx.reload()` 后旧监听不残留；
5. **上下文预算敏感性测试（Context Footprint）**：
   若扩展监听 `context` 或注入系统提示词段，断言注入文本长度在预算内且未改动时无损透传。

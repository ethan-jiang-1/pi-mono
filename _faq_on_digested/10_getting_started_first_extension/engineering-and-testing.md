# 工程化、自动化测试与防坑避险

临时脚本在本地跑通往往很容易，真正让扩展在生产里崩盘的是四类运行时暗礁：**在测试里调真实大模型导致闪烁**、**会话替换后继续使用过期 `ctx`**、**`tool_call` 抛异常触发静默误判**，以及 **把宿主 5 个包误打包进 `dependencies`**。本篇把自动化测试夹具、四大陷阱防御与 Pi Package 打包规范一次对齐。

![Pi 扩展的三秒开发循环与离线测试晋级路径](figures/first-ext-dev-loop.svg)

**先记住 4 个核心判断**：

- **测试绝不调真实 API / 消耗付费 Token**：仓库内用 `createHarness` + `fauxAssistantMessage`（外部包用 SDK `createAgentSession` + `registerFauxProvider`）做离线确定性断言。
- **区分会话替换与 `/tree`**：`newSession()` / `fork()` / `switchSession()` / `reload()` 会触发 `invalidate()` 使旧 `ctx` 抛出普通 `Error`（后续操作必须放进 `withSession`）；而 `/tree` 在同一运行时内跳转分支，不会使 `ctx` 过期。
- **`tool_call` 与 `user_bash` 都是 fail-closed**：未捕获异常会被当成阻断返回 `isError: true`，不要靠抛异常做正常控制流；预期拦截显式返回 `{ block: true, reason }`。
- **宿主 5 包只写 `peerDependencies: "*"`**：`@earendil-works/pi-coding-agent`、`@earendil-works/pi-agent-core`、`@earendil-works/pi-ai`、`@earendil-works/pi-tui`、`typebox` 绝不放进 `dependencies` 或打包进产物。

---

## 深水区：测试夹具、四大运行时陷阱与打包规范

## 一、自动化测试：使用 Harness 与 Faux Provider

为扩展编写测试时，**严禁使用真实模型 API 或消耗付费 Token**。
在 `pi-mono` 仓库内，官方测试套件提供了 `packages/coding-agent/test/suite/harness.ts` 与虚拟模型（Faux Provider）来离线确定性地驱动完整 `AgentSession`（仓库外的独立扩展包也可以直接用 SDK 的 `createAgentSession` 配合 `@earendil-works/pi-ai/compat` 的 `registerFauxProvider` 搭同等夹具）。

### 最小测试用例示例

```typescript
// test/my-extension.test.ts
import { fauxAssistantMessage } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../test/suite/harness.ts";
import myExtension from "../src/my-extension.ts";

describe("my-extension 测试套件", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	it("扩展能挂载事件、注册工具并在循环中触发逻辑", async () => {
		const eventsCaptured: string[] = [];

		const harness = await createHarness({
			extensionFactories: [
				myExtension,
				(pi) => {
					pi.registerTool({
						name: "probe_echo",
						label: "Probe Echo",
						description: "测试探针工具",
						parameters: Type.Object({ text: Type.String() }),
						async execute(_id, params) {
							return { content: [{ type: "text", text: params.text }], details: {} };
						},
					});
					// 辅助观测扩展行为的测试探针
					pi.on("tool_call", async (event) => {
						eventsCaptured.push(event.toolName);
					});
				},
			],
		});
		harnesses.push(harness);

		// 使用 fauxAssistantMessage 预设虚拟模型响应步骤
		harness.setResponses([fauxAssistantMessage("测试完成")]);

		// 发送测试消息驱动 Agent 循环
		await harness.session.prompt("执行测试");

		expect(harness.session.messages.length).toBeGreaterThan(0);
	});
});
```

运行单个测试文件（在 `packages/coding-agent` 包根目录执行）：

```bash
node "$(git rev-parse --show-toplevel)/node_modules/vitest/dist/cli.js" --run test/my-extension.test.ts
```

---

## 二、四大核心运行时陷阱与防御

### 1. 废弃上下文陷阱（Stale Context Guard）

- **真实触发条件**（核自 `packages/coding-agent/src/core/extensions/loader.ts`、`runner.ts` 与 `agent-session.ts`）：
  - 当发生**会话替换或重载**——即调用 **`ctx.newSession()`**、**`ctx.fork()`**、**`ctx.switchSession()`** 或 **`ctx.reload()`**（以及会话 `dispose()`）时，Pi 会先发出 `session_shutdown`，再调用 `oldRunner.invalidate()` 将旧 `ExtensionRunner` 与 `ExtensionRuntime` 标记为失效，并自动取消该实例通过 `pi.events.on(...)` 注册的事件总线监听。
  - **注意区分 `/tree`**：`/tree`（`ctx.navigateTree()`）是在**同一会话与同一扩展运行时内**切换分支指针，**不会**触发 `invalidate()` 或抛出过期上下文错误；分支切换只需通过 `session_tree` 事件调用 `ctx.sessionManager.getBranch()` 重建状态。
- **真实错误类型与信息**：
  - Pi **没有**专门的自定义错误子类。`assertActive()` 抛出的是**普通 `Error`**：
    ```text
    Error: This extension ctx is stale after session replacement or reload. Do not use a captured pi or command ctx after ctx.newSession(), ctx.fork(), ctx.switchSession(), or ctx.reload(). For newSession, fork, and switchSession, move post-replacement work into withSession and use the ctx passed to withSession. For reload, do not use the old ctx after await ctx.reload().
    ```
  - 凡是 `ExtensionContext` / `ExtensionCommandContext` / `ExtensionToolContext` 上的惰性 getter/方法，以及 `pi`（`ExtensionAPI`）上的操作与注册方法，在运行时失效后调用都会命中 `assertActive()` 并抛出该 `Error`。
- **防御准则**：
  - 不要在长生命周期单例或定时器回调中永久缓存 `ctx`，也不要在会话替换前提前解构出原始对象引用（例如 `const sm = ctx.sessionManager` 在替换后仍指向旧 `SessionManager`）；
  - 在 `ctx.newSession()` / `ctx.fork()` / `ctx.switchSession()` 之后需要继续操作新会话时，把后续逻辑放进 **`withSession: async (ctx) => { ... }`** 回调里，且**只使用回调参数传入的新 `ReplacedSessionContext`**（闭包里只捕获纯数据如字符串、ID）：
    ```typescript
    pi.registerCommand("handoff", {
    	description: "创建新会话并自动开始任务",
    	handler: async (_args, ctx) => {
    		const kickoff = "在新会话中继续处理待办";
    		await ctx.newSession({
    			withSession: async (nextCtx) => {
    				await nextCtx.sendUserMessage(kickoff);
    			},
    		});
    	},
    });
    ```
  - 把 `await ctx.reload(); return;` 视为命令处理器的终点，重载之后不要再访问旧 `ctx` 或旧 `pi`；
  - 定时器、子进程、Socket 等长生命周期资源在 `session_start` 启动、在 `session_shutdown` 做幂等释放。

### 2. 失败阻断陷阱（Fail-Closed 纪律）

- **机制**（核自 `packages/coding-agent/src/core/agent-session.ts` 的 `_beforeToolCall` 与 `packages/agent/src/agent-loop.ts` 的 `prepareToolCall`）：
  - Pi 的 `tool_call` 接缝是 **Fail-closed** 的：如果 `tool_call` 监听器抛出未捕获的异常（例如对未定义字段直接操作抛出 `TypeError`），`ExtensionRunner.emitToolCall()` 不会静默吞掉它，而是**阻断本次工具执行**并把错误作为 `isError: true` 的工具结果返回给模型（避免安全守卫因 Bug 失效而放行高危工具）。`user_bash` 同理：抛错时会阻断该 `!` 命令，而不会回落到本地执行。
- **防御准则**：
  - 在 `tool_call` 入口处使用 `isToolCallEventType("bash", event)` 等官方类型守卫做收窄；
  - 预期拦截应显式返回 `{ block: true, reason: "..." }`（如需在阻断后立刻终止当前工具批次而不继续让模型重试，可追加 `terminate: true`），不要靠抛异常控制业务分支。

### 3. 同名覆盖与冲突规则（Same-name Override & Conflicts）

- **机制**（核自 `packages/coding-agent/src/core/resource-loader.ts` 与 `runner.ts`）：
  - **覆盖内置工具**：扩展可以通过单对象签名 **`pi.registerTool({ name: "read", ... })`** 覆盖内置工具（无警告；若省略 `renderCall` 或 `renderResult`，会按槽位自动继承内置渲染器，但 `promptSnippet` 与 `promptGuidelines` 不会继承，需要显式声明；返回值与 `details` 结构须与内置工具保持一致）。
  - **多个扩展注册同名工具 / CLI Flag**：`detectExtensionConflicts()` 会记录冲突错误诊断，运行时**先加载的胜出**（`getAllRegisteredTools()` 与 `getFlags()` 按加载顺序先到先得）。
  - **多个扩展注册同名命令**：`resolveRegisteredCommands()` **保留所有同名命令**，按加载顺序自动追加数字调用后缀（如 `/review:1`、`/review:2`）。
  - **可替换内置扩展（`replaceable: true`）**：如果外部扩展注册了与 `builtin:mcp`、`builtin:codemode` 或 `builtin:tool-search` 同名的工具、命令或 flag（如 `/mcp`），`omitReplacedExtensions()` 会自动跳过对应的内置扩展并给出提示。
- **防御准则**：
  - 自定义工具和命令尽量使用清晰前缀（如 `mycorp_query_db`、`/gate-status`）；
  - 仅在明确要增强或接管内置行为（如为 `read` 加访问控制、或替换内置 `mcp`）时才使用同名注册。

### 4. TypeBox / `pi-schema` 校验边界与宿主依赖声明

- **Schema 写法与运行时校验**：
  - 新代码一律写 **`import { Type } from "typebox"`**（不要从 `@earendil-works/pi-ai` 导入 `Type`——已发布的 `@earendil-works/pi-ai` 不再导出它，只有宿主 `VIRTUAL_MODULES` 为旧扩展保留了兼容层）。
  - Pi 使用 **`@earendil-works/pi-schema`** 按标准 JSON Schema 校验工具参数，**不会运行 `Type.Refine()`、`Format.Set()`、`Type.Codec()`**，且 `Type.BigInt()` / `Type.Undefined()` / `Type.Void()` 会拒绝一切 JSON 入参。自定义业务规则务必在 `execute()` 内校验。
- **宿主提供包绝不写进 `dependencies`**：
  - Pi 运行时通过虚拟模块/别名向扩展提供以下 5 个宿主包：`@earendil-works/pi-coding-agent`、`@earendil-works/pi-agent-core`、`@earendil-works/pi-ai`、`@earendil-works/pi-tui`、`typebox`。
  - 分发 Pi Package 时，必须把它们写在 **`peerDependencies` 并设为 `"*"`**，**不要放进 `dependencies` 也不要打包进产物**——否则物理副本会绕过加载器映射并导致重复实例，`collectExtensionPackageWarnings()` 在启动时也会发出警告。

---

## 三、从单文件扩展升级为 Pi Package

当你的扩展出现以下需求时，应升级为标准的 **Pi Package**：

1. **引入了第三方 npm 依赖**（如 `postgres`、`@octokit/rest` 等）；
2. **多资源打包**：除了可执行的 TypeScript 代码，还需要成套附带 `skills/`、`prompts/` 模板或 `themes/`；
3. **团队/跨项目复用与分发**：需要通过 `pi install npm:...` / `pi install git:...` 一键安装、更新与资源过滤。

### 标准 Package 目录结构

```text
my-pi-package/
├── package.json          # 声明 peerDependencies、dependencies 与 "pi" manifest
├── CHANGELOG.md          # 可选：更新后向用户展示 Extension Updates
├── README.md
├── src/
│   ├── index.ts          # 扩展导出入口（jiti 直接加载 .ts，无需强制预编译）
│   └── helper.ts
├── skills/               # 附带的 Prompt 技能（便携目录形式）
│   └── code-audit/
│       └── SKILL.md
└── prompts/              # 附带的 Prompt 模板
    └── review-pr.md
```

### `package.json` 中的 `"pi"` 与依赖声明

```json
{
  "name": "@my-scope/my-pi-package",
  "version": "1.0.0",
  "keywords": ["pi-package"],
  "peerDependencies": {
    "@earendil-works/pi-coding-agent": "*",
    "typebox": "*"
  },
  "dependencies": {
    "postgres": "^3.4.0"
  },
  "pi": {
    "extensions": ["./src/index.ts"],
    "skills": ["./skills"],
    "prompts": ["./prompts"]
  }
}
```

> **Manifest 补充说明**：如果包已经遵循标准的 `extensions/`、`skills/`、`prompts/`、`themes/` 约定目录布局，甚至可以省略 `pi` 里的资源数组字段；即使 `pi` 对象里只写了 `changelogPath` 或 gallery 预览图 `image`/`video`，`hasManifestResourceFields()` 仍会回落到约定目录自动发现。

> **详细机制参见**：
> - [`08_extension_vs_package/`](../08_extension_vs_package/answer.md)（Extension 运行时 vs Package 容器判据）
> - [`09_package_ecosystem/`](../09_package_ecosystem/answer.md)（包品类分布与生态空白）
> - [`11_production_extension_repo_archetypes/`](../11_production_extension_repo_archetypes/answer.md)（生产级头部扩展工程解剖）

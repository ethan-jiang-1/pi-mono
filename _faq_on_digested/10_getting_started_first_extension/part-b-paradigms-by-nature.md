# Part B：五大性质的代码模板与最小活例

复制扩展模板时最容易踩的坑，不是语法写错，而是用错了机制层级——比如拿 `SKILL.md` 的 `allowed-tools` 当硬权限锁、从 `@earendil-works/pi-ai` 导 `Type`、依赖 `Type.Refine()` 做校验，或者只挂 `session_start` + `getEntries()` 导致 `/tree` 分支串线。下面先给出五类性质的速查锚点，再平铺每类最小可运行源码。

![Pi 扩展六类诉求性质与正交轴选型决策树](figures/extension-paradigms-decision.svg)

**4 条开写前必查边界**：

- **新代码一律 `import { Type } from "typebox"`**：`@earendil-works/pi-schema` 只按标准 JSON Schema 校验，`Type.Refine()` / `Format.Set()` / `Type.Codec()` 不执行，业务约束写进 `execute()`。
- **守卫与授权弹窗要显式声明语义**：`tool_call` 用 `isToolCallEventType()` 收窄类型并 fail-closed 返回 `{ block: true }`；`select()` / `input()` 涉及授权时补 `{ blockedKind: "permission" | "auth" }`。
- **区分 `ctx.hasUI` 与 `ctx.mode === "tui"`，区分 `agent_end` 与 `agent_settled`**：终端专属组件必须守卫 `ctx.mode === "tui"`；真正空闲通知挂 `agent_settled`。
- **工作流状态双钩子 + 活跃分支回放**：同时监听 `session_start` 与 `session_tree`，先重置内存状态再遍历 `ctx.sessionManager.getBranch()`。

| 范式 | 适用诉求 | 核心 API / 机制 | 易踩坑位 |
|---|---|---|---|
| **1. 行为守卫型** | 拦截危险命令、敏感路径 | `pi.on("tool_call")` + `isToolCallEventType` | 返回 `{ block: true }`；无 UI 时 fail-closed |
| **2. 工具能力型** | 查库、调 API、MCP | `registerTool` + `outputSchema` / `mcp.json` | 必做 `truncateHead`；禁依赖 `Type.Refine()` |
| **3. 交互感知型** | 状态栏、命令、空闲通知 | `setStatus` / `notify` / `agent_settled` | 勿用 `agent_end`；自定义组件必查 `tui` |
| **4. 模式工作流型** | 只读模式、计划、待办 | `setActiveTools` + `appendEntry` + `getBranch()` | 漏挂 `session_tree` 或误用 `getEntries()` |
| **5. 纯流程知识型** | SOP、清单、规范 | `.pi/skills/<name>/SKILL.md` | `allowed-tools` 被忽略，不能做硬限制 |

---

## 深水区：五大范式完整源码模板

## 范式 1：行为守卫型（Guards / Safety）

**适用场景**：敏感路径防写入、危险命令二次确认、提交前强制代码检查。
**核心原则**：**Fail-closed（失败阻断）**。守卫必须在宿主层拦截，不能把安全责任交给大模型自我约束；用 `isToolCallEventType()` 做类型收窄，并为权限确认类选择器显式标注 `blockedKind: "permission"`。

```typescript
// .pi/extensions/guard-dangerous-command.ts
import { type ExtensionAPI, isToolCallEventType } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	const dangerousPatterns = [/\brm\s+(-rf?|--recursive)/i, /\bsudo\b/i, /\b(chmod|chown)\b.*777/i];

	// 监听工具调用接缝 (tool_call)
	pi.on("tool_call", async (event, ctx) => {
		// 使用官方类型守卫收窄内置 bash 事件，直接获得强类型 event.input.command
		if (!isToolCallEventType("bash", event)) return undefined;

		const command = event.input.command;
		const isDangerous = dangerousPatterns.some((pattern) => pattern.test(command));
		if (!isDangerous) return undefined;

		if (!ctx.hasUI) {
			// 非交互模式（print / json），fail-closed 默认阻断
			return { block: true, reason: "高危命令在非交互模式下被自动阻断" };
		}

		// select 默认上报 blockedKind: "question"；权限审批场景显式声明 "permission"（OSC 7501）
		const choice = await ctx.ui.select(
			`检测到高风险命令:\n\n  ${command}\n\n是否允许执行?`,
			["Yes", "No"],
			{ blockedKind: "permission" },
		);

		if (choice !== "Yes") {
			// 返回阻断结果，理由回传给模型；如需阻断并结束本轮批次，可额外设置 terminate: true
			return { block: true, reason: "用户已明确拒绝执行该命令" };
		}

		return undefined;
	});
}
```

> **要点**：
> - 挂在 `pi.on("tool_call")` 接缝上；用 `isToolCallEventType("bash", event)` 替代手工判断 `event.toolName` 与类型断言；
> - 阻断时返回 `{ block: true, reason: "..." }`（按需加 `terminate: true` 跳过后续自动模型续轮）；
> - `ctx.ui.confirm()` 默认上报 `blockedKind: "permission"`，`select()` 与 `input()` 默认上报 `"question"`，涉及授权/鉴权时应传入 `{ blockedKind: "permission" | "auth" }` 让支持 OSC 7501 的终端准确展示阻塞原因。

---

## 范式 2：工具能力型（Capabilities / Custom Tools）

**适用场景**：给 Agent 新增专属能力（查库、调业务微服务接口、结构化查询）。
**核心原则**：**从 `"typebox"` 导入 `Type` + 理解 `@earendil-works/pi-schema` 运行时校验边界 + 输出长度截断 + 可选 `outputSchema` 结构化返回**。

```typescript
// .pi/extensions/my-query-service-tool.ts
import {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	type ExtensionAPI,
	truncateHead,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const QuerySchemaParams = Type.Object({
	tableName: Type.String({ description: "目标表名称，如 users, orders" }),
	includeIndexes: Type.Optional(Type.Boolean({ description: "是否包含索引详情，默认 false" })),
});

const QuerySchemaOutput = Type.Object({
	tableName: Type.String(),
	columns: Type.Array(Type.String()),
	truncated: Type.Boolean(),
});

interface QuerySchemaDetails {
	tableName: string;
	truncated: boolean;
	error?: string;
}

export default function (pi: ExtensionAPI) {
	pi.registerTool({
		name: "query_database_schema",
		label: "Query DB Schema",
		description: "查询内部业务数据库的指定表结构定义与索引。输出超过 50KB 或 2000 行时会截断。",
		promptSnippet: "查询内部业务数据库表结构与索引定义",
		promptGuidelines: [
			"编写 SQL 或分析表关联前，先调用 query_database_schema 确认真实列定义。",
		],
		parameters: QuerySchemaParams,
		// 声明 outputSchema 时，成功结果应返回匹配的 structuredContent：
		// 模型仍看 content 文本，codemode 脚本则直接拿到结构化的 structuredContent；
		// pi.getAllTools() 也会暴露该 outputSchema 元数据。
		outputSchema: QuerySchemaOutput,
		async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
			try {
				// 自定义业务校验写在 execute() 内，不要依赖 Type.Refine()
				if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(params.tableName)) {
					const details: QuerySchemaDetails = {
						tableName: params.tableName,
						truncated: false,
						error: "invalid table name",
					};
					return {
						content: [{ type: "text", text: `非法表名: ${params.tableName}` }],
						details,
						isError: true,
					};
				}

				const { text, columns } = await fetchTableSchema(params.tableName, params.includeIndexes);

				// 核心防护：复用内置截断工具，默认上限 50KB / 2000 行，防止塞爆上下文
				const truncation = truncateHead(text, {
					maxLines: DEFAULT_MAX_LINES,
					maxBytes: DEFAULT_MAX_BYTES,
				});
				const safeOutput = truncation.truncated
					? `${truncation.content}\n...[输出已截断: ${truncation.outputLines}/${truncation.totalLines} 行，请缩小查询范围]`
					: truncation.content;
				const details: QuerySchemaDetails = {
					tableName: params.tableName,
					truncated: truncation.truncated,
				};

				return {
					content: [{ type: "text", text: safeOutput }],
					structuredContent: {
						tableName: params.tableName,
						columns,
						truncated: truncation.truncated,
					},
					details,
				};
			} catch (err: unknown) {
				const message = err instanceof Error ? err.message : String(err);
				const details: QuerySchemaDetails = {
					tableName: params.tableName,
					truncated: false,
					error: message,
				};
				return {
					content: [{ type: "text", text: `查询失败: ${message}` }],
					details,
					isError: true,
				};
			}
		},
	});
}

async function fetchTableSchema(
	name: string,
	_includeIndexes?: boolean,
): Promise<{ text: string; columns: string[] }> {
	const columns = ["id", "status", "created_at"];
	return {
		text: `Table ${name}: id (bigint), status (varchar), created_at (timestamp)`,
		columns,
	};
}
```

> **TypeBox 导入与 `@earendil-works/pi-schema` 校验边界（必读）**：
> - **新代码必须从 `"typebox"` 导入 `Type` / `Static` / `TSchema`**（字符串枚举辅助 `StringEnum` 仍在 `@earendil-works/pi-ai`）。已发布的 `@earendil-works/pi-ai` 已移除 TypeBox 重导出；仅宿主 `VIRTUAL_MODULES`（`packages/coding-agent/src/core/extensions/virtual-modules.ts` 与 `pi-ai-extension-view.ts`）为旧扩展保留了兼容映射。
> - 运行时参数校验由 **`@earendil-works/pi-schema`** 按标准 JSON Schema 执行（并在校验前做宽松类型收敛，如数字字符串转数字、`"true"` 转 `true`、单值转单元素数组、可选字段的 `null` 丢弃）。
> - **JSON Schema 之外的 TypeBox 特性不会生效**：`Type.Refine()` 细化断言不执行、`Format.Set()` 自定义格式不校验、`Type.Codec()` 不做编解码（`execute()` 收到原始 JSON 值）、`Type.BigInt()` / `Type.Undefined()` / `Type.Void()` 会拒绝一切 JSON 入参。任何业务约束校验都应放在 `execute()` 内部。

> **什么时候手写 `registerTool`，什么时候用 MCP？**
> - 如果外部服务已经提供了标准 MCP（stdio 或 streamable HTTP）服务，**直接在 `~/.pi/agent/mcp.json`（用户级）或 `.pi/mcp.json`（项目级，需项目信任）的 `mcpServers` 中配置（或运行 `pi mcp add`）**，**绝不要写进 `settings.json`**。
> - 如果希望扩展在代码里按需为当前会话动态挂载 MCP Server，调用 **`pi.registerMcpServer(name, config)`**（与 `mcp.json` 同结构；同名时 `mcp.json` 优先；可配 `unregisterMcpServer()` / `getMcpServers()`）。
> - 如果扩展异步连接远端服务并延后注册 `codemode` / `deferred` 工具，可用 **`pi.registerPendingNamespace(namespace, ready)`**（配合 `pi.getPendingNamespaces()`）向运行时声明连接中的命名空间，让 `codemode` 脚本在工具注册完成前就能排队调用并等待就绪。
> - 仅在需要深度定制本地逻辑、精细控制 TUI 渲染或直接操作 Pi 运行时状态时手写 `registerTool`。

---

## 范式 3：交互与感知型（Presentation / TUI）

**适用场景**：在底部状态栏显示系统信息、添加快捷命令、在 Agent 彻底空闲时发出通知。
**核心原则**：**纯单向投影，不产生决策副作用；区分 `agent_end` 与 `agent_settled`**。

```typescript
// .pi/extensions/my-status-and-notify.ts
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	// 1. 注册 Slash 命令手动触发
	pi.registerCommand("status-check", {
		description: "展示当前环境状态并在状态栏更新",
		handler: async (_args, ctx) => {
			const memoryUsage = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1);

			// setStatus 接收 (key, text | undefined)，在 TUI 与 RPC 均可安全调用
			ctx.ui.setStatus("heap", `Heap: ${memoryUsage} MB`);
			ctx.ui.notify("已刷新内存监控指标", "info");
		},
	});

	// 2. 监听 agent_settled（而非 agent_end）：仅当自动重试、压缩与排队续轮全部结束后触发
	pi.on("agent_settled", async (event, ctx) => {
		if (!ctx.hasUI) return;
		const suffix = event.aborted ? "（已中止）" : "";
		ctx.ui.notify(`Agent 本轮工作已彻底完成${suffix}，请检视结果`, "info");
	});
}
```

> **模式守卫区分**：`ctx.hasUI` 在 TUI 与 RPC 模式下都为 `true`（适合 `select` / `confirm` / `input` / `notify` / `setStatus`）；如果要使用 `ctx.ui.custom()`、自定义组件工厂或 `onTerminalInput()` 等终端专属能力，必须检查 **`ctx.mode === "tui"`**。

---

## 范式 4：模式工作流型（Workflow / State Machine）

**适用场景**：为 Agent 引入全新工作流（只读探索模式、计划模式、待办状态机、子代理编排）。
**核心原则**：**工具降权（`setActiveTools`）+ 分支安全的状态重建（同时监听 `session_start` 与 `session_tree`，并扫描 `ctx.sessionManager.getBranch()`）**。

```typescript
// .pi/extensions/workflow-readonly-explore.ts
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

interface ModeState {
	isReadOnly: boolean;
	toolsBeforeReadOnly?: string[];
}

export default function (pi: ExtensionAPI) {
	let state: ModeState = { isReadOnly: false };

	function applyToolState(ctx?: ExtensionContext) {
		if (state.isReadOnly) {
			if (state.toolsBeforeReadOnly === undefined) {
				state.toolsBeforeReadOnly = pi.getActiveTools();
			}
			// 工具降权：只保留只读探索工具
			pi.setActiveTools(["read", "grep", "find", "ls"]);
		} else {
			// 恢复进入只读模式前记录的工具集（或当前全部工具）
			pi.setActiveTools(state.toolsBeforeReadOnly ?? pi.getAllTools().map((t) => t.name));
			state.toolsBeforeReadOnly = undefined;
		}
		if (ctx?.hasUI) {
			ctx.ui.setStatus("mode", state.isReadOnly ? "MODE: READONLY-EXPLORE" : undefined);
		}
	}

	// 参照 packages/coding-agent/examples/extensions/todo.ts：
	// 先清空内存状态，再只扫描当前活跃分支 getBranch()，避免读到 /tree 废弃分支的历史条目
	function reconstructState(ctx: ExtensionContext) {
		state = { isReadOnly: false };
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && entry.customType === "readonly-mode" && entry.data) {
				state = { ...(entry.data as ModeState) };
			}
		}
		applyToolState(ctx);
	}

	// 关键：session_start 负责启动/恢复/重载/fork，session_tree 负责同会话内 /tree 分支跳转
	pi.on("session_start", async (_event, ctx) => reconstructState(ctx));
	pi.on("session_tree", async (_event, ctx) => reconstructState(ctx));

	// 注册切换命令
	pi.registerCommand("explore-mode", {
		description: "切换只读探索模式 / 正常写入模式",
		handler: async (_args, ctx) => {
			state.isReadOnly = !state.isReadOnly;
			applyToolState(ctx);

			// 状态落盘（不进 LLM 上下文），保证 /tree 跳转与 /resume 可重建
			pi.appendEntry("readonly-mode", state);

			ctx.ui.notify(
				state.isReadOnly ? "已进入只读探索模式（写工具已禁用）" : "已恢复正常可写模式",
				"info",
			);
		},
	});
}
```

> **为什么不能只在 `session_start` 里调 `getEntries()`？**
> 1. `/tree` 在同一会话内切换分支时**不会触发 `session_start`**，只会触发 `session_tree`；
> 2. `getEntries()` 返回整个 JSONL 文件里所有分支（含已放弃分支）的全部条目；用 `getBranch()` 才能只沿着根到当前叶节点的活跃路径准确回放状态，且先重置默认值能保证回退到首次写入前的节点时正确归零。

> **进阶工作流配套 API**：
> - **子代理 / 旁路模型计费**：工作流如果另起了独立子代理会话或旁路推理调用，用 **`pi.appendUsage({ kind, provider, model, usage, note? })`** 把用量记入当前会话账本（计入页脚成本与 `/session` 按模型统计，不污染模型上下文）。
> - **动态模型路由**：如果工作流希望按阶段（例如规划 vs 编码）自动切换底层物理模型，可用 **`pi.registerVirtualModel(...)`** 注册虚拟模型路由（参见 `packages/coding-agent/examples/extensions/jev-router.ts`）。

---

## 范式 5：纯流程知识型（Declarative / Zero-code）

**适用场景**：项目构建排错规范、PR 审查 SOP、领域检查清单。
**实现方式**：零代码，纯 Markdown。

在项目 `.pi/skills/` 下创建目录与技能文件（例如 `code-review/SKILL.md`，路径形如 `.pi/skills/<skill-name>/SKILL.md`）：

```markdown
---
name: code-review
description: 项目代码审查 SOP。当用户要求审查 PR、检查改动或做合并前核对时遵循。
# 可选：设为 true 时隐藏于自动发现，仅允许用户通过 /skill:code-review 显式触发
# disable-model-invocation: true
---

# 项目代码审查流程

当执行代码审查时，按以下规范进行：

1. **依赖与锁文件**：检查是否误改了 `package-lock.json` 或放宽了精确版本锁定。
2. **TypeScript 纪律**：严禁出现无必要的 `any`，检查导出类型与边界校验。
3. **测试覆盖**：改动逻辑必须伴随对应单元测试或回归测试。
4. **输出格式**：
   - [Blocker] 阻断级缺陷
   - [Suggestion] 优化建议
   - [Praise] 代码亮点
```

> **Frontmatter 字段边界（核自 `packages/coding-agent/src/core/skills.ts` 与 `packages/coding-agent/docs/skills.md`）**：
> - Pi 运行时真正消费的 frontmatter 字段只有三个：**`name`**、**`description`**（必填，缺失则不加载）和 **`disable-model-invocation`**（布尔值，为 `true` 时不注入 `<available_skills>`，只能通过 `/skill:<name>` 手动触发）。
> - Agent Skills 规范里的 `allowed-tools` 会被 Pi 解析但**完全忽略**——不要把它写进模板误导团队以为模型已被锁定只读；需要硬性工具权限控制时，必须改用范式 1（`tool_call` 守卫）或范式 4（`pi.setActiveTools()`）。
> - **判据**：凡是"告诉 Agent 应该按照什么顺序思考、看哪些文件、输出什么格式"的软性知识规范，**一律写成 Skill**，不要为此编写 TypeScript 代码。

# Part C：复杂实战：多轴协同的审查门禁工作流

把命令、钩子、工具集、弹窗和持久化塞进同一个扩展时，最常见的失控点是两件事：**状态多处维护导致权限与 UI 脱节**，以及在 `before_agent_start` 里直接返回 `{ systemPrompt: ... }` 击穿 KV Prompt Cache。本篇用一个完整可运行的「安全审查与执行门禁（Audit Gate）」展示如何用单一 `GateState` 权威源把 6 条正交轴干净地收拢。

![多轴协同审查门禁工作流架构与状态流](figures/composite-workflow-axes.svg)

**读代码前先抓 4 条骨架判断**：

- **单一状态源驱动全部副作用**：`GateState`（`active` / `planApproved` / `toolsBeforeGate`）是唯一事实源，所有工具降权与状态栏刷新均经由 `syncRuntimeState(ctx)`。
- **硬权限隔离靠 `setActiveTools()`，不靠口头提醒**：未批准前仅放行 `read` / `grep` / `find` / `ls` 与 `submit_plan_for_approval`；无 UI 模式下 fail-closed 返回 `approved: false`。
- **KV Cache 保护优先用 `event.systemPromptOptions.sections`**：Pi 的 `diffSystemPromptSections()` 只对变动的 `<audit_gate>` 区段发差量 patch，绝不返回 `{ systemPrompt }` 拍平并覆盖首条 system message。
- **`/tree` 回溯零串线**：`session_start` 与 `session_tree` 共用 `reconstructState(ctx)`，先清空内存状态再按 `ctx.sessionManager.getBranch()` 回放。

| 速查模块 | 核心职责 | 关键 API |
|---|---|---|
| 状态同步器 `syncRuntimeState` | 统一切换只读/恢复工具集与状态栏 | `setActiveTools()`、`getActiveTools()`、`setStatus()` |
| 分支回放器 `reconstructState` | 覆盖启动、恢复、`/reload`、`/fork`、`/tree` | `session_start`、`session_tree`、`getBranch()` |
| 缓存友好规则注入 | 门禁开启时挂载约束、解锁后删除区段 | `before_agent_start`、`systemPromptOptions.sections` |
| 审批闭环工具 | 结构化提交方案 + 人工权限确认 | `registerTool({ outputSchema })`、`ctx.ui.confirm()` |

---

## 深水区：轴组合设计、完整实现与执行时序

本节实现一个企业级常用功能：**安全审查与执行门禁（Audit Gate & Plan Mode）**，同时落地三项关键工程纪律：
- 使用 **`import { Type } from "typebox"`**（而非旧的 `@earendil-works/pi-ai` 重导出）；
- 通过 **`event.systemPromptOptions.sections`** 做结构化提示词区段贡献（消除覆写整段 `systemPrompt` 导致的 KV Prompt Cache 击穿）；
- 同时监听 **`session_start`** 与 **`session_tree`** 并扫描 **`ctx.sessionManager.getBranch()`**，保证 `/tree` 分支跳转状态精确。

## 1. 业务目标与轴的组合设计

我们要实现这样一个工作流：

1. 用户输入 `/gate` 进入安全门禁模式；
2. **工具降权**：Agent 只能进行只读探索（`read` / `grep` / `find` / `ls` 及审批工具），禁止写入代码或执行 bash 命令；
3. **结构化区段注入**：在 `before_agent_start` 中向 `event.systemPromptOptions.sections.audit_gate` 写入门禁约束（而非整段替换 `systemPrompt`）；
4. **自定义工具**：注册专用工具 `submit_plan_for_approval`（声明 `outputSchema` 并返回 `structuredContent`），供 Agent 提交结构化计划；
5. **UI 状态感知与审批**：在底部状态栏显示 `[GATE: LOCKED - PLAN ONLY]`，审批弹窗通过 `ctx.ui.confirm()` 触发（默认上报 OSC 7501 `blockedKind: "permission"`）；
6. **分支感知的状态持久化**：状态通过 `pi.appendEntry()` 落盘，并在 `session_start` 与 `session_tree` 中通过 `getBranch()` 重建；
7. 用户在终端审批通过后，恢复进入门禁前的工具集并允许执行改动。

### 正交轴使用表

| 动作 | 涉及的扩展轴 | 具体 API |
|---|---|---|
| 触发门禁 | 轴 1：注册命令 | `pi.registerCommand("gate", ...)` |
| 注入计划约束（缓存友好） | 轴 2：循环接缝结构化贡献 | `pi.on("before_agent_start", ...)` 修改 `event.systemPromptOptions.sections` |
| 禁止越权工具 | 轴 4：运行时工具降权 | `pi.setActiveTools(toolNames: string[])` |
| 提交计划审批 | 轴 2.2：注册工具面 | `pi.registerTool({ name: "submit_plan_for_approval", outputSchema, ... })` |
| 状态栏与权限确认 | 轴 5：UI 呈现 | `ctx.ui.setStatus(...)` 与 `ctx.ui.confirm(...)` |
| 状态跨分支存活 | 轴 6：会话持久化 | `pi.appendEntry("audit-gate", ...)` + `session_start` / `session_tree` 扫描 `ctx.sessionManager.getBranch()` |

---

## 2. 完整实现代码

```typescript
// .pi/extensions/workflow-audit-gate.ts
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { type Static, Type } from "typebox";

interface GateState {
	active: boolean;
	planApproved: boolean;
	submittedPlan?: string;
	toolsBeforeGate?: string[];
}

const SubmitPlanParams = Type.Object({
	summary: Type.String({ description: "改动概览" }),
	affectedFiles: Type.Array(Type.String(), { description: "将要修改的文件路径列表" }),
	steps: Type.Array(Type.String(), { description: "具体的实施步骤" }),
});

type SubmitPlanInput = Static<typeof SubmitPlanParams>;

interface SubmitPlanDetails {
	active: boolean;
	approved: boolean;
	plan?: SubmitPlanInput;
}

const SubmitPlanOutput = Type.Object({
	approved: Type.Boolean(),
	active: Type.Boolean(),
});

export default function (pi: ExtensionAPI) {
	let state: GateState = { active: false, planApproved: false };

	function syncRuntimeState(ctx?: ExtensionContext) {
		if (state.active && !state.planApproved) {
			if (state.toolsBeforeGate === undefined) {
				state.toolsBeforeGate = pi.getActiveTools();
			}
			// 轴 4：降权为只读工具集 + 审批工具
			pi.setActiveTools(["read", "grep", "find", "ls", "submit_plan_for_approval"]);
			if (ctx?.hasUI) ctx.ui.setStatus("gate", "[GATE: LOCKED - PLAN ONLY]");
		} else {
			// 恢复进入门禁前的工具集（或当前全部工具）
			pi.setActiveTools(state.toolsBeforeGate ?? pi.getAllTools().map((t) => t.name));
			state.toolsBeforeGate = undefined;
			if (ctx?.hasUI) ctx.ui.setStatus("gate", state.active ? "[GATE: APPROVED]" : undefined);
		}
	}

	// 1. 轴 6：分支感知的状态重建（覆盖启动、恢复、/reload、/fork 与 /tree）
	function reconstructState(ctx: ExtensionContext) {
		state = { active: false, planApproved: false };
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && entry.customType === "audit-gate" && entry.data) {
				state = { ...(entry.data as GateState) };
			}
		}
		syncRuntimeState(ctx);
	}

	pi.on("session_start", async (_event, ctx) => reconstructState(ctx));
	pi.on("session_tree", async (_event, ctx) => reconstructState(ctx));

	// 2. 轴 1：注册控制命令
	pi.registerCommand("gate", {
		description: "启用或解除安全审查门禁（/gate 开启，/gate off 解除）",
		handler: async (args, ctx) => {
			if (args.trim() === "off") {
				state = { active: false, planApproved: false, toolsBeforeGate: state.toolsBeforeGate };
				ctx.ui.notify("已解除安全门禁", "info");
			} else {
				state = { active: true, planApproved: false, toolsBeforeGate: state.toolsBeforeGate };
				ctx.ui.notify("已启用安全审查门禁：必须先提交计划并通过审批", "warning");
			}
			syncRuntimeState(ctx);
			pi.appendEntry("audit-gate", state);
		},
	});

	// 3. 轴 2：通过结构化 systemPromptOptions.sections 注入约束，避免击穿 KV Prompt Cache
	pi.on("before_agent_start", (event) => {
		if (state.active && !state.planApproved) {
			// section 名称须符合 /^[a-z][a-z0-9_-]*$/ 且不能为 "preamble"
			event.systemPromptOptions.sections.audit_gate = [
				"当前处于安全审查门禁阶段：你只能阅读文件，严禁直接修改代码或运行写命令。",
				"分析完成后，必须调用 submit_plan_for_approval 工具提交结构化修改方案等待审批。",
			].join("\n");
		} else {
			delete event.systemPromptOptions.sections.audit_gate;
		}
	});

	// 4. 轴 2.2：注册提交计划的审批专用工具
	pi.registerTool({
		name: "submit_plan_for_approval",
		label: "Submit Plan",
		description: "向人类工程师提交代码变更计划以获取写入授权",
		promptSnippet: "在审查门禁模式下提交结构化变更计划以申请写权限",
		promptGuidelines: [
			"处于安全审查门禁模式时，先用只读工具调研清楚，再调用 submit_plan_for_approval 提交方案。",
		],
		parameters: SubmitPlanParams,
		outputSchema: SubmitPlanOutput,
		async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
			if (!state.active) {
				const details: SubmitPlanDetails = { active: false, approved: true };
				return {
					content: [{ type: "text", text: "门禁未启用，无需审批，请直接操作。" }],
					structuredContent: { approved: true, active: false },
					details,
				};
			}

			if (!ctx.hasUI) {
				const details: SubmitPlanDetails = { active: true, approved: false };
				return {
					content: [{ type: "text", text: "当前为非交互模式，无法人工审批计划，写权限保持锁定。" }],
					structuredContent: { approved: false, active: true },
					details,
					isError: true,
				};
			}

			// 轴 5：弹出交互式审批弹窗（confirm 默认上报 blockedKind: "permission"）
			const promptText =
				`Agent 提交了修改计划:\n\n概览: ${params.summary}\n涉及文件: ${params.affectedFiles.join(", ")}\n步骤:\n` +
				params.steps.map((s, i) => `  ${i + 1}. ${s}`).join("\n");

			const approved = await ctx.ui.confirm("代码变更计划审批", promptText);

			if (approved) {
				state.planApproved = true;
				state.submittedPlan = JSON.stringify(params);
				syncRuntimeState(ctx);
				pi.appendEntry("audit-gate", state);
				const details: SubmitPlanDetails = { active: true, approved: true, plan: params };
				return {
					content: [{ type: "text", text: "计划审批通过，写权限已解锁，可以开始修改文件并运行测试。" }],
					structuredContent: { approved: true, active: true },
					details,
				};
			}

			const details: SubmitPlanDetails = { active: true, approved: false };
			return {
				content: [{ type: "text", text: "计划被人类工程师拒绝，请重新评估或向用户询问细节。" }],
				structuredContent: { approved: false, active: true },
				details,
			};
		},
	});
}
```

> **为什么绝不要在 `before_agent_start` 里直接返回 `{ systemPrompt: event.systemPrompt + ... }`？**
> （与 [`11_production_extension_repo_archetypes/`](../11_production_extension_repo_archetypes/answer.md) 的 KV Cache 纪律及 `packages/coding-agent/docs/extensions.md` 一致）
> - 返回 `{ systemPrompt }` 会写入 `currentOptions.forceSystemPrompt`（见 `packages/coding-agent/src/core/extensions/runner.ts` 与 `system-prompt.ts`），把整个结构化系统提示词拍平成一段不透明文本并覆盖首条 system message。每当门禁状态切换一次，**首条提示词前缀就会变化，直接击穿 Provider 的 KV Prompt Cache**，导致 TTFT 飙升与缓存重计费，还会破坏后续扩展对结构化区段的读写。
> - **首选做法**：像 `packages/coding-agent/examples/extensions/prompt-customizer.ts` 一样直接维护 **`event.systemPromptOptions.sections.<tag>`**（或 `promptGuidelines`）。Pi 通过 `diffSystemPromptSections()` 对比模型已持有的区段，只追加一条差量 system message 修补变动的 `<audit_gate>` 区段；在支持会话中段 system message 的模型上，前序对话的 KV Cache 前缀得以保留。
> - **替代做法（面向全 Provider 的一次性尾部提示）**：如果约束只需挂在单轮用户输入前，且希望彻底不碰系统区段，也可以参照 `@plannotator` 与 `packages/coding-agent/examples/extensions/plan-mode/index.ts`，先判断 `if (event.messageType !== "user") return;` 再返回 `{ message: { customType, content, display: false } }` 将提醒追加在对话末尾（Conversation Suffix）。

---

## 3. 运行时执行流与时序全景

下图展示该扩展在 Pi 循环中的实际介入过程：

```text
用户输入: "修掉 auth 里的 token 过期 bug"
    |
    v
[Pi 循环接缝: before_agent_start]
    |  └─> 设置 event.systemPromptOptions.sections.audit_gate
    |      (Pi 仅对变动的 <audit_gate> 区段做增量 patch，保留前缀缓存)
    v
LLM 生成决策 (第一轮思考)
    |  └─> 调用 read("auth.ts")
    v
[工具分发校验]
    |  └─> "read" 在 setActiveTools 白名单内，允许执行 -> 结果回传 LLM
    v
LLM 生成决策 (第二轮思考)
    |  └─> 调用 submit_plan_for_approval({ summary, affectedFiles, steps })
    v
[submit_plan_for_approval.execute]
    |  └─> ctx.ui.confirm() 弹窗等待人工确认 (OSC 7501 blockedKind: "permission")
    |        ├─ [拒绝] --> 返回 approved: false，写权限保持锁定
    |        └─ [批准] --> planApproved = true + 恢复 toolsBeforeGate
    |                      + appendEntry 落盘 + 下一轮移除 audit_gate 区段
    v
LLM 收到批准结果 -> 进入第三轮执行 -> 调用 edit 修改代码并运行测试

(若用户事后执行 /tree 跳回审批前节点)
    |
    v
[Pi 树导航事件: session_tree]
    |  └─> reconstructState(ctx) 扫描 ctx.sessionManager.getBranch()
    |      -> 状态精确回滚为 planApproved: false，工具重新降权为只读
```

---

## 4. 三问裁决验证

检验上述设计的合理性：

1. **每条轴有没有独立存在的理由？**
   - 轴 1 提供用户显式控制入口（`/gate`）；
   - 轴 2 通过结构化 `systemPromptOptions.sections` 告知模型当前处于门禁约束；
   - 轴 4 用 `setActiveTools()` 做硬权限隔离（防止模型幻觉直接写入）；
   - 轴 2.2 提供结构化审批提交闭环（含 `outputSchema` / `structuredContent`）；
   - 轴 6 通过 `appendEntry` + `session_start`/`session_tree` + `getBranch()` 保证分支回溯与会话恢复不失真。
   各司其职，无冗余轴。
2. **各条轴会不会冲突？**
   - 状态由单一权威源 `GateState` 管理，`syncRuntimeState()` 统一同步工具集与 UI 状态栏，无竞态冲突。
3. **去掉某条轴，功能是否严重退化？**
   - 去掉轴 4（工具降权），模型可能忽略提示词直接调 `edit` 改写文件；
   - 去掉轴 6（或漏挂 `session_tree` / 误用 `getEntries()`），用户执行 `/tree` 回溯历史节点后，审批状态会出现跨分支幽灵串线。
   因此该组合是经过验证的最小完备闭环。

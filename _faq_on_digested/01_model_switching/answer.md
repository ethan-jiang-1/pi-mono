# 答案：pi-mono 里怎么换模型

## 先说你一定会碰到的困惑

在终端里切个模型本该很直觉，但用过两天你会发现两个容易踩坑的细节：**第一，为什么我用 `Ctrl+P` 或 `/model` 敲 `Enter` 换了模型，新开一个会话又变回去了？** **第二，为什么切完模型，thinking level 有时候跟着变了，有时候又报错说不支持 `off`？**

原因很简单：pi-mono 把「**会话内试一下**」和「**改全局默认**」刻意拆成了两条线，并给 thinking level 设了一条五级回落 + 能力裁剪漏斗。

![模型切换 persist 分叉与 thinking level 五级回落链](figures/model-switch-and-persist.svg)

## 三句话结论

- **默认不落盘**：`Ctrl+P` 轮换、`/model` 按 `Enter`、以及 RPC 指令全都走 `persist: false`（只写当前会话 transcript）；**只有按 `Ctrl+S`（或 SDK 传 `{ persist: true }`）才会写入 `settings.json`**。
- **非空 scope 会自动纳新**：当你存在 `scopedModels` 时，用 `Ctrl+S` 保存新的全局默认模型，系统会顺手把它追加进 `scopedModels` 和 `enabledModels`，免得「全局默认不在 `Ctrl+P` 轮换里」这种怪事。
- **模型持久化不会顺手改 thinking 默认**：`setModel(..., { persist: true })` 不会覆盖全局 `defaultThinkingLevel`；切模型后的最终档位严格按右图的五级回落链算出，再经 `clampThinkingLevel()` 按新模型能力裁剪。

> 下面是完整操作矩阵、SDK/RPC 代码、CLI 歧义消除规则、provider 特例与全量默认模型表。

---

## 深水区：完整入口、解析链与源码锚点

## 一、TUI 里的三种换模型方式

### 1. `Ctrl+P` / `Shift+Ctrl+P`（Windows/WSL：`Alt+P`）—— 模型轮换

| 快捷键 | 键位 ID | 动作 | 对应方法 |
|---|---|---|---|
| `Ctrl+P` | `app.model.cycleForward` | 轮换到下一个模型 | `session.cycleModel("forward")` |
| `Shift+Ctrl+P`（Windows/WSL：`Alt+P`） | `app.model.cycleBackward` | 轮换到上一个模型 | `session.cycleModel("backward")` |

轮换列表来自 `session.scopedModels`（经 `--models`、`settings.enabledModels` 或 `/scoped-models` 配置）；未设置 scope 时轮换所有当前有可用凭据的模型（`modelRuntime.getAvailableSnapshot()`）。

- 当设置了单模型 scope 且当前活动模型落在 scope 之外时，`Ctrl+P` 会切回该唯一的 scoped 模型，而不是误报无模型可切；从 scope 之外向前轮换也会落在第一个 scoped 模型上。
- 轮换列表里也可能包含扩展通过 `pi.registerVirtualModel()` 注册的虚拟模型（每次请求按规则路由到具体物理模型，页脚显示实际路由模型，`/session` 按物理模型计费，详见 `packages/coding-agent/docs/virtual-models.md`）。

### 2. `Ctrl+L` / `/model` —— 模型选择器

打开交互式列表，展示所有可用模型（按 provider 分组，可带 `label` 来源标记如 `preset`、`hf cache`、`draft for <preset>`），支持模糊搜索与过滤；后台 catalog 刷新到达时不会打断当前滚动与高亮位置，方向键移动搜索光标也不会重置选中项。

- **按 `Enter`**：调用 `session.setModel(model, { persist: false })`，只切换当前会话模型（状态栏提示 `Model: <id>`）。
- **按 `Ctrl+S`（`app.models.save`）**：调用 `session.setModel(model, { persist: true })`，同时设为全局默认模型（状态栏提示 `Default model: <provider>/<id>`）。
- `/model <searchTerm>` 也可直接按精确引用快速切换，未精确命中时带搜索词打开选择器。

### 3. `/scoped-models` —— 配置轮换列表

打开勾选界面（`ScopedModelsSelectorComponent`），按 `Space` 勾选/取消哪些模型参与 `Ctrl+P` 轮换，并用 `Alt+↑` / `Alt+↓` 调整轮换顺序：

- **勾选变更即时作用于当前会话**：通过 `session.setScopedModels(...)` 更新内存中的 `scopedModels`（不落盘）。
- **按 `Ctrl+S`（`app.models.save`）持久化**：通过 `settingsManager.setEnabledModels(...)` 写入 `settings.json` 的 `enabledModels`。

### 4. `persist` 语义：会话内生效 vs 写入全局默认

`AgentSession` 的 `setModel`、`cycleModel`、`setThinkingLevel`、`cycleThinkingLevel` 均接受 `ModelMutationOptions { persist?: boolean }`（定义于 `packages/coding-agent/src/core/agent-session.ts`），默认 `persist` 为 `false`（仅当前会话生效，写入会话 transcript）：

- **`Ctrl+P` 轮换不 persist**：`interactive-mode.ts` 调用 `session.cycleModel(direction)` 不传 `persist`。
- **`Ctrl+L` / `/model` 与 `/thinking` 选择器分两路**：`Enter` 走 `{ persist: false }`；`Ctrl+S`（`app.models.save` / `app.thinking.save`）走 `{ persist: true }`。
- **非空 scope 自动纳新**：调用 `setModel` / `cycleModel` 传 `{ persist: true }` 时，若当前会话存在非空 `scopedModels`，`_addPersistedDefaultToNonEmptyScope()` 会把新默认模型同步追加进 `scopedModels` 与 `settings.enabledModels`，避免全局默认落在 scope 之外。
- **RPC 不改全局默认**：`set_model`、`cycle_model`、`set_thinking_level`、`cycle_thinking_level` 均不传 `persist`。
- **模型持久化不改写 thinking 默认**：`setModel(..., { persist: true })` 不会隐式覆盖全局 `defaultThinkingLevel`。

---

## 二、Thinking Level 切换与解析链

| 快捷键 | 键位 ID | 动作 | 对应方法 |
|---|---|---|---|
| `Shift+Tab` | `app.thinking.cycle` | 轮换当前模型支持的 thinking level | `session.cycleThinkingLevel()` |
| `Ctrl+T` | `app.thinking.toggle` | 折叠/展开 thinking 块（纯显示层，不改变模型推理） | — |
| `Ctrl+S`（`/thinking` 内） | `app.thinking.save` | 把当前高亮档位存为全局 `defaultThinkingLevel` | `session.setThinkingLevel(level, { persist: true })` |

Pi 定义的完整 thinking level 序列（`packages/coding-agent/src/core/defaults.ts` `THINKING_LEVEL_OPTIONS`）为：

```
off → minimal → low → medium → high → xhigh → max
```

实际可选列表由 `session.getAvailableThinkingLevels()` 经 `getSupportedThinkingLevels(model)` 按目标模型能力裁剪。例如：

- `openai` / `openai-codex` 上的 **`gpt-6.3-astra`**（及 `gpt-6-astra`、`gpt-6.1-sol`、`gpt-6.2-astra`、`gpt-6.2-sol`，见 `packages/ai/catalog/families/openai.ts` `GPT_6_NO_NONE_EFFORT_MODEL_IDS`）拒绝 `none` 与 `minimal` 推理档，因此 `off` 与 `minimal` 不可用。
- `minimax` / `minimax-cn` 的 `MiniMax-M3.1-Flash` 同样不能关闭思考。
- **llama.cpp 本地模型**（`packages/coding-agent/src/extensions/llama/provider.ts`）：若服务端 `chat_template_caps.reasoning_effort_levels` 报告了模板支持的档位，`/thinking` 原样展示这些档位，并通过 `chat_template_kwargs` 显式打开思考（即便服务端预设 `reasoning = off`）。

### 切换模型时的 thinking level 解析优先级

切换模型时，并非简单重置为固定默认值，而是由 `AgentSession._getThinkingLevelForModelSwitch(targetModel, explicitLevel)` 按五级回落链计算，再交给 `setThinkingLevel()` 按目标模型能力 clamp（`clampThinkingLevel`）：

1. **`scopedModels` 里的显式档位（`explicitLevel`）**：如 `--models sonnet:high` 或 `scopedModels: [{ model, thinkingLevel: "xhigh" }]`。
2. **按模型的全局覆盖（`modelThinkingLevels`）**：`settingsManager.getModelThinkingLevel(targetModel.provider, targetModel.id)`，键为 `"<provider>/<id>"`。
3. **全局默认思考档位（`defaultThinkingLevel`）**：`settingsManager.getDefaultThinkingLevel()`（在 `/thinking` 中按 `Ctrl+S` 保存）。
4. **当前会话的 `this.thinkingLevel`**。
5. **内置兜底常量 `DEFAULT_THINKING_LEVEL`**：`"medium"`（`packages/coding-agent/src/core/defaults.ts`）。

### 跨模型切换与会话中思考档位行为

- **切模型时丢弃旧模型的 thinking block**：避免把前一个模型的推理过程扁平化为纯文本发给新模型导致内容串台。
- **系统提示词 `<model>` 段自动同步**：`packages/coding-agent/src/core/system-prompt.ts` 会向模型渲染 `<model>` 段（`You are powered by the model ...`），每次请求前 `AgentSession._preparePromptAndToolLoadout()` 按当前模型重新计算并用 `diffSystemPromptSections()` 增量更新（防止如 Qwen4 等模型因未知自身身份而跳过推理）。
- **逐轮 effort 持久化与中途切档**：
  - Anthropic 内置模型启用 `compat.supportsMidConvoEffort`（`packages/ai/src/api/anthropic-messages.ts`）时，记录每轮实际 `providerThinkingLevel`，并在后续请求里通过 effort-only system message 与 thinking binding controls 重放，避免陈旧的 signed-thinking 前缀引发 400。
  - OpenAI GPT-6 系列（`OPENAI_MID_CONVO_EFFORT_MODEL_IDS`）支持以 `configuration_update` 中途修改 reasoning effort 并保留 prompt cache。

---

## 三、背后机制：调用链与扩展事件

```
TUI 快捷键（interactive-mode.ts）
  → defaultEditor.onAction("app.model.cycleForward" / "app.model.cycleBackward" / "app.model.select")
    → this.session.cycleModel(direction)
    → this.session.setModel(model, { persist })
    → this.session.setScopedModels(models)
    → this.session.cycleThinkingLevel()
    → this.session.setThinkingLevel(level, { persist })
```

`cycleModel(direction, options)` 内部流程（`packages/coding-agent/src/core/agent-session.ts`）：

1. 若 `this._scopedModels` 非空，过滤出当前仍有可用凭据的条目走 `_cycleScopedModel()`；否则取 `modelRuntime.getAvailableSnapshot()` 走 `_cycleAvailableModel()`。
2. 查找当前模型下标，经 `getNextCycleIndex(currentIndex, length, direction)` 计算下一项（若仅有一个可用且当前已是它，返回 `undefined`）。
3. 通过 `_getThinkingLevelForModelSwitch(nextModel, explicitLevel)` 计算目标 thinking level。
4. 更新 `this.agent.state.model`，写入 `sessionManager.appendModelChange(provider, id)`；若 `options.persist` 为 `true`，写入 `settingsManager.setDefaultModelAndProvider(...)` 并调用 `_addPersistedDefaultToNonEmptyScope()`。
5. 调用 `this.setThinkingLevel(thinkingLevel)`（按新模型能力 clamp；若档位变化，记录 transcript 并触发会话事件 `thinking_level_changed` 与扩展事件 `thinking_level_select`）。
6. 若模型发生变化，通过 `_emitModelSelect(nextModel, previousModel, source)` 触发扩展事件 **`model_select`**（类型为 `ModelSelectEvent`，定义于 `packages/coding-agent/src/core/extensions/types.ts`，字段为 `{ type: "model_select", model, previousModel, source: "set" | "cycle" | "restore" }`）。

---

## 四、SDK、RPC 与 CLI 等价操作

### SDK（`AgentSession`）

```ts
import { createAgentSession, ModelRuntime } from "@earendil-works/pi-coding-agent";

const modelRuntime = await ModelRuntime.create();
const opus = modelRuntime.getModel("anthropic", "claude-opus-5-5");
const gpt = modelRuntime.getModel("openai", "gpt-6.2-sol");

const { session } = await createAgentSession({
	modelRuntime,
	model: opus,
	thinkingLevel: "high",
	scopedModels: [
		...(opus ? [{ model: opus, thinkingLevel: "xhigh" as const }] : []),
		...(gpt ? [{ model: gpt }] : []),
	],
});

// 轮换模型（默认仅当前会话生效）
await session.cycleModel("forward");
await session.cycleModel("backward");

// 直接选模型（加 { persist: true } 可同时写入全局默认）
if (gpt) await session.setModel(gpt);

// 更新内存中的轮换列表
if (opus && gpt) {
	session.setScopedModels([
		{ model: opus, thinkingLevel: "xhigh" },
		{ model: gpt },
	]);
}

// 切换与查询 thinking level
session.cycleThinkingLevel();
session.setThinkingLevel("high");
session.getAvailableThinkingLevels();
```

### RPC（stdin/stdout JSON Lines，`packages/coding-agent/src/modes/rpc/rpc-types.ts`）

```json
{"type": "get_available_models"}
{"type": "cycle_model"}
{"type": "set_model", "provider": "anthropic", "modelId": "claude-opus-5-5"}
{"type": "set_thinking_level", "level": "high"}
{"type": "cycle_thinking_level"}
{"type": "get_available_thinking_levels"}
```

### CLI 解析规则（`packages/coding-agent/src/core/model-resolver.ts`）

- **`--provider` 必须配 `--model`**（`packages/coding-agent/src/main.ts`）：单独传 `--provider` 会输出错误诊断并退出；反之只传 `--model` 合法。
- **跨 provider 候选收集，不再受 catalog 顺序左右**（`resolveModelReference`）：
  1. 先收集所有精确/模糊候选；`provider/id` 写法里的 `provider/` 是提示（以兼容如 `zai/glm-5` 这类自带斜杠的模型 ID），若具名 provider 有凭据则胜出。
  2. 否则若其余候选中恰好只有一个 provider 有可用凭据，该候选胜出。
  3. 否则若具名匹配存在且其余候选都无凭据，仍选中具名匹配（便于首次配合 `--api-key` 使用）。
  4. 仍有多个 provider 竞争时返回 `ambiguous` 错误并要求显式 `--provider` 或 `provider/model`；`--api-key` 本身不参与 provider 选择。
- **`rank` 与 `label`**：`BaseModel`（`packages/ai/src/types.ts`）支持跨 provider 统一尺度的 `rank`（数值越低越优先，未设为 `0`）与 `label` 短注记。`bestFuzzyMatch()` 优先选 `rank` 最低的条目（防止模糊 `--model` 命中 llama.cpp 的 draft 模型而非对应 preset），`/model` 与 `/scoped-models` 显示并按 `label` 匹配，扩展 provider 也可设置这两个字段。
- **启动初始模型优先级（`findInitialModel`）**：① 非继续/恢复会话时的 `scopedModels[0]` → ② `settings` 中已保存且有凭据的 `defaultProvider`/`defaultModelId` → ③ 按 `defaultModelPerProvider` 顺序找第一个有凭据的内置默认模型 → ④ 第一个可用模型。
- **模型恢复告警全模式化**：会话恢复/分叉遇到已移除的模型时，interactive、print、JSON、RPC 均上报 `Could not restore model <provider>/<model>`，不再静默替换。

---

## 五、目录生成、Provider 特例与各内置 Provider 默认模型

### 目录生成与 Provider 特例

- **模型目录源文件**：内置目录由 `packages/ai/catalog/`（`catalog/generate.ts`、`catalog/providers/<id>.ts`、`catalog/families/`）统一生成，产物为 `packages/ai/src/providers/<id>.models.ts`、`packages/ai/src/models.generated.ts` 及 gitignored 的 `packages/ai/src/providers/data/<id>.json`（统一承载 chat、image、classifier 三类模型访问器）。
- **Anthropic OAuth 下的 `claudeCodeToolNames`**（`packages/ai/src/api/anthropic-messages.ts`、`packages/ai/src/providers/anthropic.ts`）：**默认值为 `true`**（`isOAuth && options?.claudeCodeToolNames !== false`），使用 Claude Pro/Max OAuth token 时会把内置工具按 Claude Code 命名发送（如 `read` → `Read`、`bash` → `Bash`），并在返回时映射回原名；如需发送字面原名，需显式配置 `claudeCodeToolNames: false`（例如 `anthropicProvider({ claudeCodeToolNames: false })` 或单次请求 `AnthropicOptions`）。
- **Google AI Ultra plan（`google-ai-ultra`）**：走 `google-interactions` API，但**不在 `builtinProviders()` 中**（见 `packages/ai/src/providers/google-ai-ultra.ts` 与 `packages/ai/src/providers/all.ts`），因为 Google 逐应用审批 OAuth client，宿主应用需自行注册 client 并调用 `googleAiUltraProvider(client)` 挂载；OAuth 认证同时支持 `signedInLabel` 字段。
- **llama.cpp 决策模型与 `/model` 列表分化**：`packages/coding-agent/src/extensions/llama/provider.ts` 中 `isChatModel()` 排除纯决策模型（`output_modalities` 含 `"decisions"` 且不含 `"text"`），这类模型走 `typesafe-system-one` 仅作为分类器存在、不出现在 `/model` 中；开启 router 自动加载时，`/model` 还会列出未加载的 Hugging Face cache 与 `--models-dir` 模型并在首次请求时按需加载。
- **`kimi-coding` baseUrl**：走 OpenAI Chat Completions（`https://api.kimi.com/coding/v1`），在 `models.json` 覆盖其 `baseUrl` 时须包含 `/v1`。

### 内置 Provider 默认聊天模型（`defaultModelPerProvider`）

来源：`packages/coding-agent/src/core/model-resolver.ts`。依赖某 provider 默认模型的脚本应以此表为准：

| Provider | 默认模型 ID |
|---|---|
| `amazon-bedrock` | `us.anthropic.claude-opus-5-5` |
| `ant-ling` | `Ling-3.1-flash` |
| `anthropic` | `claude-opus-5-5` |
| `openai` / `azure` / `openai-codex` | `gpt-6.2-sol` |
| `radius` | `deepseek-v4.1-flash` |
| `nvidia` | `nvidia/nemotron-3.5-super-vl-120b-a12b` |
| `deepseek` | `deepseek-v4-pro` |
| `google` / `google-vertex` | `gemini-4-argon` |
| `google-ai-ultra` | `gemini-4-hydrogen` |
| `github-copilot` | `gpt-6.1-sol` |
| `openrouter` | `moonshotai/kimi-k2.7-code` |
| `vercel-ai-gateway` | `zai/glm-5.3` |
| `xai` | `grok-4.7` |
| `groq` | `openai/gpt-oss-120b` |
| `cerebras` | `gpt-oss-120b` |
| `zai` / `zai-coding-cn` | `glm-5.3` |
| `mistral` | `mistral-medium-latest` |
| `minimax` / `minimax-cn` | `MiniMax-M3` |
| `moonshotai` / `moonshotai-cn` | `kimi-k2.7-code` |
| `huggingface` | `moonshotai/Kimi-K2.7-Code` |
| `fireworks` | `accounts/fireworks/models/kimi-k3` |
| `together` | `moonshotai/Kimi-K3` |
| `baseten` | `zai-org/GLM-5.3` |
| `opencode` / `opencode-go` | `kimi-k3.1-pro` |
| `kimi-coding` | `kimi-for-coding` |
| `meta` | `muse-spark-1.3` |
| `cloudflare-workers-ai` | `@cf/zai-org/glm-5.3` |
| `cloudflare-ai-gateway` | `workers-ai/@cf/zai-org/glm-5.3` |
| `qwen-token-plan` / `qwen-token-plan-cn` / `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `qwen3.8-max` |
| `xiaomi` / `xiaomi-token-plan-cn` / `xiaomi-token-plan-ams` / `xiaomi-token-plan-sgp` | `mimo-v2.6-pro` |

---

## 引用

- 源码：`packages/coding-agent/src/core/agent-session.ts` — `setModel()`、`cycleModel()`、`setScopedModels()`、`setThinkingLevel()`、`cycleThinkingLevel()`、`_getThinkingLevelForModelSwitch()`、`_emitModelSelect()`、`_addPersistedDefaultToNonEmptyScope()`
- 源码：`packages/coding-agent/src/core/model-resolver.ts` — `defaultModelPerProvider`、`resolveModelReference()`、`resolveCliModel()`、`findInitialModel()`、`bestFuzzyMatch()`
- 源码：`packages/coding-agent/src/core/extensions/types.ts` — `ModelSelectEvent`（`model_select`）、`ThinkingLevelSelectEvent`（`thinking_level_select`）
- 源码：`packages/coding-agent/src/modes/interactive/interactive-mode.ts`、`components/model-selector.ts`、`components/scoped-models-selector.ts`、`components/thinking-selector.ts`
- 源码：`packages/coding-agent/src/modes/rpc/rpc-types.ts`、`packages/coding-agent/src/modes/rpc/rpc-mode.ts`
- 源码：`packages/ai/src/api/anthropic-messages.ts`、`packages/ai/src/providers/anthropic.ts`、`packages/ai/src/providers/google-ai-ultra.ts`、`packages/ai/catalog/`
- `_digested/`：[agent/01-Anatomy/1.1_Agent_Info.md](../../_digested/agent/01-Anatomy/1.1_Agent_Info.md) — Agent 状态与循环配置
- `_digested/`：[integration/03-runtime-api.md](../../_digested/integration/03-runtime-api.md) — SDK/RPC 模型管理 API

---

## 版本史

- **v0.84.3–v0.85.0**：引入 `ModelMutationOptions { persist }` 会话/全局分离语义、非空 scope 自动追加持久化默认模型、`compat.supportsMidConvoEffort` 逐轮 effort 重放。
- **v0.99.0–v1.0.3**：新增虚拟模型（`pi.registerVirtualModel`）、`--provider` 强制配 `--model`、目录模型大统一（chat/image/classifier）、`azure-openai-responses` provider 改名 `azure`。
- **v1.2.0–v1.4.0**：llama.cpp 区分决策模型（`typesafe-system-one`）与 chat 模型；`--model` 改为先收集跨 provider 候选再由凭据消歧；切换模型时丢弃旧模型 thinking block；`kimi-coding` 切换至 OpenAI Chat Completions（`/v1`）。
- **v1.5.0–v1.8.0**：模型目录生成器从旧脚本迁入 `packages/ai/catalog/`；默认模型多轮换代（Opus 5.5、GPT-6.2 Sol、Gemini 4 Argon、GLM 5.3、Kimi K2.7/K3.1 Pro 等）；修复单模型 scope 下 `Ctrl+P` 轮换语义与选择器抗后台刷新。
- **v1.9.0–v1.10**：新增模型 `rank`/`label`、`google-ai-ultra`（`google-interactions` API）、系统提示词 `<model>` 段、Radius 默认 `deepseek-v4.1-flash`（`balanced` 虚拟模型退役）、`gpt-6.3-astra`、`claudeCodeToolNames` 开关及 llama.cpp chat template thinking 档位探测。

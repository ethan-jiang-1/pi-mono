# 答案：第三方中转的模型怎么挂，才能不和官方 DeepSeek 冲突

## 先说你一定会碰到的困惑

想同时保留官方 `api.deepseek.com` 和第三方中转，结果刚把中转写进 `models.json` 的 `"deepseek"` 下面，官方条目就不见了；换个新 provider 名隔离以后，多轮工具调用又突然报错或推理内容丢了。

这是因为 pi-mono 里**模型身份是 `provider` + `id` 二元组**（同名 upsert 只在同一 provider 内发生），而一旦离开 `"deepseek"` 且 `baseUrl` 不含 `deepseek.com`，**官方的 `detectCompat()` 魔法探测会全部失效**。

![第三方中转 Provider 身份隔离与 upsert 冲突对比](figures/provider-identity-and-upsert.svg)

## 核心判断与边界

- **独立 provider 名才能并存**：给第三方中转起一个新 provider 名（下面沿用实测过的 `micuapi`），模型 `id` 写第三方 `/v1/models` 暴露的原名，`baseUrl` 指向第三方——官方 `deepseek` 和第三方**井水不犯河水**。
- **换名后必须手补 `compat`**：第三方 `baseUrl` 不含 `deepseek.com` 且 `provider !== "deepseek"` 时，官方 DeepSeek 的 `detectCompat()` 自动探测全部不命中，必须在 `models.json` 里手动补齐 `compat` 字段（以及决定是否显式开启 `supportsStrictMode`）。
- **官方目录 ID 与跨 provider 歧义**：官方 DeepSeek 内置目录已收敛为 `deepseek-flash`（`DeepSeek V4.1 Flash`）与 `deepseek-v4-pro`（`DeepSeek V4 Pro`），而第三方中转常使用带日期后缀或不同命名的 ID；`models.json` 里 `id` 必须与第三方服务端接受的值一致，且跨 provider 同名裸 ID 会触发歧义报错，需用 `provider/model` 或 `--provider` 消歧（硬锁定须成对传 `--provider` + `--model`）。
- **未知端点默认更保守**：未知 OpenAI 兼容端点默认 `supportsStrictMode: false` 且不再对工具历史发空 `"tools": []`，按中转实际兼容性显式声明 `compat`。

> 下面是冲突语义、完整 `models.json` 示例、与官方 `compat` 逐项对照表、扩展动态注册特例及实测记录。

---

## 深水区：身份语义、完整配置与 `compat` 逐项对照

## 一、模型身份与"冲突"的精确语义

源码：`packages/coding-agent/src/core/provider-composer.ts`（`applyModelsJson()`、`modelFromJson()`、`composeModelProvider()`），每个 chat `Model` 对象包含 `{ provider, id, baseUrl, api, ... }`。

- **同 provider + 同 id 才会覆盖**：`applyModelsJson()` 对 `config.models` 的合并语义是 **upsert by chat model id**——若你在 `deepseek` 下写了同 `id` 条目，它会替换官方条目（换成你的 `baseUrl` 与 `compat`）；未命中的 `id` 则追加。`modelOverrides` 作为最高层用户覆盖，在自定义模型 upsert 与扩展模型替换之后再叠加。
- **不同 provider 完全独立**：TUI `/model` 里按 provider 分组展示，官方 `deepseek` 与自定义 `micuapi` 可同时在线。
- **CLI 解析里 `provider/model` 只是提示，不是硬约束**：`resolveModelReference()`（`packages/coding-agent/src/core/model-resolver.ts`）会把整串 `provider/model` 也作为别家模型 ID 再匹配一次（以兼容 `zai/glm-5` 这类自带斜杠的网关模型 ID）。当 `micuapi` 未配置凭据时，请求可能落到另一家有凭据的同名模型；需要硬锁定 provider 时应传 `--provider <id> --model <id>`（注意 `--provider` 必须成对配 `--model`，孤立 `--provider` 会直接报错退出）。
- **跨 provider 同名裸 ID 会报歧义**：当两个 provider 下存在完全相同的 `id`（例如都有 `deepseek-v4-flash-0731`）且都或都未配置凭据时，裸 `--model <id>` 会报 `ambiguous across providers`，须写全限定 `micuapi/<id>` 或显式 `--provider`。

> 最常见误区：把第三方中转直接配进 `"deepseek"` provider 下。这样同 ID 模型只剩一个 `baseUrl`，无法与官方 `api.deepseek.com` 并存。

---

## 二、方案 A（推荐）：`models.json` 新增独立 Provider

配置文件位于 `~/.pi/agent/models.json`（默认 `join(getAgentDir(), "models.json")`，在 `packages/coding-agent/src/core/model-runtime.ts` 中解析，每次打开 `/model` 会重读，会话中修改无需重启）。

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "micuapi": {
      "baseUrl": "https://www.micuapi.ai/v1",
      "api": "openai-completions",
      "apiKey": "$MICUAPI_API_KEY",
      "models": [
        {
          "id": "deepseek-v4-flash-0731",
          "name": "DeepSeek V4 Flash 0731 (micuapi)",
          "reasoning": true,
          "input": ["text"],
          "contextWindow": 1000000,
          "maxTokens": 384000,
          "compat": {
            "thinkingFormat": "deepseek",
            "requiresReasoningContentOnAssistantMessages": true,
            "maxTokensField": "max_tokens",
            "supportsStrictMode": false,
            "supportsReasoningEffort": false
          }
        },
        {
          "id": "deepseek-v4-pro-0813",
          "name": "DeepSeek V4 Pro 0813 (micuapi)",
          "reasoning": true,
          "input": ["text"],
          "contextWindow": 1000000,
          "maxTokens": 384000,
          "compat": {
            "thinkingFormat": "deepseek",
            "requiresReasoningContentOnAssistantMessages": true,
            "maxTokensField": "max_tokens",
            "supportsStrictMode": false,
            "supportsReasoningEffort": false
          }
        }
      ]
    }
  }
}
```

### 官方内置 DeepSeek vs 第三方中转的 `compat` 差异（源码对照）

官方内置 DeepSeek 目录由 `packages/ai/catalog/providers/deepseek.ts` 与 `packages/ai/catalog/families/deepseek.ts` 定义，经 `packages/ai/catalog/generate.ts` 生成 `packages/ai/src/providers/deepseek.models.ts`：

- 内置两个模型：**`deepseek-flash`**（显示名 `DeepSeek V4.1 Flash`，`input: ["text", "image"]`，`contextWindow: 1000000`，`maxTokens: 384000`，`thinkingLevelMap: DEEPSEEK_V4_FLASH_THINKING_LEVEL_MAP`，`finalize` 追加 `supportsMidConvoSystemMessages: true`）与 **`deepseek-v4-pro`**（显示名 `DeepSeek V4 Pro`，`input: ["text"]`，`1000000` / `384000`，`DEEPSEEK_V4_THINKING_LEVEL_MAP`）。
- 两个官方内置模型统一继承 provider 级 compat：`supportsStore: false`、`maxTokensField: "max_tokens"`、`requiresReasoningContentOnAssistantMessages: true`、`thinkingFormat: "deepseek"`、**`supportsStrictMode: true`**。

而在运行时请求层，`packages/ai/src/api/openai-completions.ts` 的 `detectCompat()` / `getCompat()` 会根据 `provider` 和 `baseUrl` 做自动推断。第三方中转不命中 `isDeepSeek`（`provider === "deepseek" || baseUrl.toLowerCase().includes("deepseek.com")`），逐项差异如下：

| Compat 字段 | 官方 `deepseek`（内置目录 + `detectCompat`） | 未知第三方中转（默认推断） | 配置建议 |
|---|---|---|---|
| `thinkingFormat` | `"deepseek"`（发 `thinking: { type: "enabled" / "disabled" }`） | `"openai"`（发 `reasoning_effort`） | **必须手写 `"deepseek"`**（注：`"ant-ling"` 在 `getCompat()` 中作为 `"deepseek"` 的弃用别名保留，新配置直接写 `"deepseek"`） |
| `requiresReasoningContentOnAssistantMessages` | `true` | `false` | **必须手写 `true`**（多轮工具调用时重放 assistant 的 `reasoning_content`） |
| `maxTokensField` | `"max_tokens"`（`useMaxTokens` 含 `isDeepSeek`） | `"max_completion_tokens"` | 若中转或后端只认 `max_tokens`，手写 `"max_tokens"` |
| `supportsStrictMode` | 官方目录显式设为 **`true`** | `detectCompat` 默认 **`false`** | 保持 `false` 更稳妥；仅当中转与上游均确认支持 JSON Schema strict 工具采样时显式设 `true` |
| `supportsReasoningEffort` | `true`（`isDeepSeek` 不在排除列表） | `true`（第三方也不在排除列表） | 默认即可；仅当中转明确拒绝 `reasoning_effort` 字段时设 `false` |
| `supportsDeveloperRole` | `false`（仅 `isOpenAI` 为 `true`） | `false`（用 `system` 角色） | 无需处理 |
| `supportsStore` | `false` | `true` | 若中转拒绝 `store` 字段，手写 `false` |
| `requiresToolsWithToolHistory` | `false` | `false`（无工具时不再发 `"tools": []`） | 若旧网关（如旧版 LiteLLM 前置 Anthropic）要求有工具历史必带 `tools`，手写 `true` |

补充常用配置细节：

- **`thinkingLevelMap`（可选）**：官方规则在 `packages/ai/catalog/families/deepseek.ts`：`DEEPSEEK_V4_THINKING_LEVEL_MAP` 为 `{ minimal: null, low: null, medium: null, high: "high", max: "max" }`；`DEEPSEEK_V4_FLASH_THINKING_LEVEL_MAP` 额外打开 `low: "low"`。第三方行为一致可照抄，不确定则留空走默认。
- **其他常见第三方 `compat` 开关**（`packages/ai/src/providers/compat-schema.ts`）：
  - `requiresNonNullAssistantContent`：工具调用 assistant 消息用空串替代 `null`。
  - `promptCacheKeyMode`（`"auto" | "enabled" | "disabled"`）：控制是否发送 prompt cache key。
  - `vllmPriority`：向 vLLM（`--scheduling-policy priority`）发送顶层 `priority`。
  - `supportsMaxOutputTokens`（`OpenAIResponsesCompat`）：控制 Responses 请求是否带 `max_output_tokens`（默认 `true`）。
  - `supportsMessageThreads`（`AnthropicMessagesCompat`）：转发 Anthropic `thread` 字段的网关可开启（`anthropic` 与 `api.anthropic.com` 默认开启）。
- **`apiKey` 写法**：支持 `$ENV` / `${ENV}` 环境变量插值、`!command` 命令输出或字面量；也可省略并通过 `/login micuapi` 存入 `auth.json`。
- **模型 ID 必须与第三方服务端一致**：不要把第三方暴露的 ID 改写成官方 ID，否则请求直接返回 `model_not_found`。

---

## 三、方案 B（备选）：覆写官方 Provider 的 `baseUrl`

如果**不再直连官方**，只想把官方 `deepseek` 整条通道切到代理/中转：

```json
{
  "providers": {
    "deepseek": {
      "baseUrl": "https://www.micuapi.ai/v1"
    }
  }
}
```

在 `applyModelsJson()` 中，未写 `models` 时官方模型全部继承新的 `baseUrl`（`config.baseUrl ?? model.baseUrl`），同时因为 `provider` 仍为 `"deepseek"`，官方目录里已写入的 compat 与 `detectCompat()` 规则继续生效。代价是官方 `api.deepseek.com` 被完全替换，无法与中转并存；且前提是中转接受官方目录里的模型 ID（`deepseek-flash` / `deepseek-v4-pro`），否则仍需覆写 `models`。

---

## 四、扩展注册、动态目录与常见生态特例

除 `models.json` 静态配置外，第三方或自定义 provider 还涉及以下运行时路径：

- **扩展动态注册与 `rank`/`label`**：扩展可调用 `pi.registerProvider("micuapi", { baseUrl, api, models, refreshModels })`（`packages/coding-agent/docs/custom-provider.md`），模型定义支持 `ProviderModelConfigBase` 中的可选 `rank`（跨 provider 统一优先序，数值越小越靠前，模糊匹配优先）与 `label`（`/model` 列表与搜索注记，见 `packages/coding-agent/src/core/provider-composer.ts`）。
- **`RefreshModelsContext.baseUrl` 与 OpenRouter 按 Key 个性化目录**：
  - `packages/ai/src/models.ts` 的 `RefreshModelsContext` 暴露已合成后的 `baseUrl`（包含 `models.json` 的区域覆盖，例如 `https://us.openrouter.ai/api/v1`）。
  - `packages/ai/src/providers/openrouter.ts` 的 `personalizeOpenRouterCatalog()`（由 `packages/coding-agent/src/core/model-runtime.ts` 通过 `withPersonalizedCatalog` 挂载）在有 key 时向 `<baseUrl>/models/user` 拉取该 key 实际可用的 chat 模型、上下文上限与定价；匿名无 key 时原样返回，image/classifier 模型不过滤，仅 `401`/`403`/`404`（例如自建代理无该端点）时回退原目录。
- **Azure Foundry 双 API 范例**：`azure` provider（原 `azure-openai-responses`）同时支持 `azure-openai-responses` 与 `openai-completions` 两种 API 分发，`AZURE_OPENAI_DEPLOYMENT_NAME_MAP` / `azureDeploymentName` 对两种路径都生效，可将只讲 Chat Completions 的部署（如 `deepseek-v4-pro`）直接挂在 `azure` 下。
- **Google AI Ultra（`google-ai-ultra` / `google-interactions`）**：走 `google-interactions` API，不纳入 `builtinProviders()`（见 `packages/ai/src/providers/google-ai-ultra.ts` 与 `packages/ai/src/providers/all.ts`），因 Google 按应用单独审批 OAuth client，需宿主自行注册并挂载。
- **决策模型协议（`pi-decision`）**：网关型 provider 可通过 `POST <baseUrl>/decision` 提供结构化决策模型（与 `pi-messages` 并列）。
- **归属头、UA 与 `kimi-coding`**：OpenRouter / NVIDIA NIM / OpenCode 的归属头与统一 User-Agent（`pi/<version> (<platform>; <runtime>/<runtime version>; <arch>)`，非 Node/Bun 环境为 `pi/<version> (browser)`）统一由 `packages/ai/src/utils/identity.ts` 注入；`baseUrl` 命中 `opencode.ai` 的自定义 provider 也会发送 `x-opencode-session`；覆盖 `kimi-coding` 的 `baseUrl` 时须保留 `/v1` 路径。

---

## 五、使用方式

- **TUI**：`/model` 中 `micuapi` 与官方 `deepseek` 分组并排；`/login micuapi` 录入或更新凭据。
- **CLI**：`pi --provider micuapi --model deepseek-v4-flash-0731`，或 `pi --model micuapi/deepseek-v4-flash-0731`（跨 provider 同名且无凭据保护时建议显式加 `--provider`）。
- **SDK**：`createAgentSession({ modelRuntime, model: modelRuntime.getModel("micuapi", "deepseek-v4-flash-0731") })`。

---

## 六、历史实测记录（micuapi，2026-08-18）

以下为提问当时对第三方中转 `https://www.micuapi.ai/v1` 的实测结果（用于说明 `models.json` 字段为何如此填写）：

| 探测项 | 实测结果 |
|---|---|
| `GET /v1/models` | 返回 `deepseek-v4-flash-0731`、`deepseek-v4-pro-0813` |
| `POST /v1/chat/completions` | 正常返回；`message` 带 `reasoning` 与 `reasoning_details`，`usage` 含 `reasoning_tokens` |
| `thinking: {"type":"enabled"}` / `{"type":"disabled"}` | 均接受，开启时返回推理内容 |
| `reasoning_effort: "high"` | 接受不报错（示例中 `supportsReasoningEffort: false` 仅为保守关闭，非强制） |
| 带 `tools`（function calling） | 正常返回 `tool_calls`（`finish_reason: "tool_calls"`） |
| 传入未暴露模型 ID | 返回 `model_not_found`，证明 `models.json` 里 `id` 必须与服务端原名一致 |

> 安全提醒：不要把真实 API key 明文写进仓库或聊天记录；请使用 `$MICUAPI_API_KEY` 环境变量插值或 `/login micuapi` 存入本地 `auth.json`，已泄露的 key 应及时在服务商控制台轮换。

---

## 七、引用

- 源码：`packages/coding-agent/src/core/provider-composer.ts` — `applyModelsJson()`、`modelFromJson()`、`applyExtension()`、`composeModelProvider()`、`ProviderModelConfigBase`
- 源码：`packages/coding-agent/src/core/model-runtime.ts` — `registerProvider()`、`withPersonalizedCatalog()`、`models.json` 加载
- 源码：`packages/coding-agent/src/core/model-resolver.ts` — `resolveModelReference()`、`resolveCliModel()`
- 源码：`packages/ai/src/api/openai-completions.ts` — `detectCompat()`、`getCompat()`、`thinkingFormat` 发送逻辑
- 源码：`packages/ai/src/providers/compat-schema.ts` — `OpenAICompletionsCompat`（含 `thinkingFormat` 与 `"ant-ling"` 弃用别名）
- 源码：`packages/ai/catalog/providers/deepseek.ts`、`packages/ai/catalog/families/deepseek.ts`、`packages/ai/catalog/generate.ts`
- 源码：`packages/ai/src/providers/openrouter.ts`、`packages/ai/src/providers/google-ai-ultra.ts`、`packages/ai/src/utils/identity.ts`
- 官方文档：`packages/coding-agent/docs/models.md`、`packages/coding-agent/docs/models-configuration.md`、`packages/coding-agent/docs/custom-provider.md`、`packages/coding-agent/docs/providers.md`
- `_digested/`：[agent/05-Infra/5.2_AI_Auth_Subsystem.md](../../_digested/agent/05-Infra/5.2_AI_Auth_Subsystem.md) — 凭据生命周期与 `models.json` 组合层次

---

## 版本史

- **v0.85.1**：`models.json` `applyModelsJson` upsert 与 `detectCompat` 魔法探测机制定型；新增 `vllmPriority`、`supportsMaxOutputTokens`。
- **v1.0.0–v1.0.3**：未知 OpenAI 兼容端点 `supportsStrictMode` 默认翻为 `false`；`--provider` 必须配 `--model`；`azure-openai-responses` 改名 `azure` 并支持 `openai-completions` 双 API 分发。
- **v1.2.0–v1.4.0**：新增 `RefreshModelsContext.baseUrl` 与 OpenRouter 按 key 个性化目录（`personalizeOpenRouterCatalog`）；归属头与 UA 收敛至 `packages/ai/src/utils/identity.ts`；`kimi-coding` 覆盖需带 `/v1`。
- **v1.5.0–v1.7.0**：模型目录生成器迁至 `packages/ai/catalog/`（原生成脚本移除）；无工具请求不再发 `"tools": []`（改由 `requiresToolsWithToolHistory` 显式控制）；新增 `requiresNonNullAssistantContent`、`promptCacheKeyMode`、`supportsMessageThreads`、`pi-decision`；`thinkingFormat: "ant-ling"` 转为 `"deepseek"` 弃用别名。
- **v1.9.0–v1.10**：官方 DeepSeek 目录收敛为 `deepseek-flash`（DeepSeek V4.1 Flash）与 `deepseek-v4-pro`（默认开 `supportsStrictMode: true`）；扩展自定义模型支持 `rank` 与 `label`；新增 `google-ai-ultra`（`google-interactions` API）。

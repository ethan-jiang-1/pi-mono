# 10g. 轴 7：注册模型提供商、虚拟模型与 MCP 服务器

静态兼容端点写在 `models.json` / `mcp.json` 最省心，但碰到企业动态刷新目录、自定义 `/login` OAuth、按轮次/成本动态路由，或者随扩展包捆绑 MCP 服务时，纯 JSON 配置就表达不了了。轴 7 的核心两难是**什么时候留在声明式配置，什么时候升格到扩展注册**。

- **`pi.registerProvider()` 有两种粒度**：只传 `baseUrl`/`headers` 可重定向内置 provider 并继承模型目录；传完整 `Provider` 或 `models` 时注意 `rank` 跨全 provider 共享排序、`label` 参与搜索匹配。
- **`pi.registerVirtualModel()` 分离选择态与派发态**：单条虚拟模型按请求动态选物理模型，并保留分支级路由 `state` 供重放与费用记账。
- **`pi.registerMcpServer()` 不落盘且低于 `mcp.json`**：校验底层已统一到 `@earendil-works/pi-schema`；同名服务器以 `mcp.json` 为准，独立 `pi mcp` CLI 不加载扩展。

## 用户问题

Pi 内置了主流模型提供商和内置 MCP 支持，但如果企业内部有自定义模型网关、私有协议后端、按任务动态选模型的路由器，或者需要随扩展一起动态注册 MCP 服务器，该怎么接入？什么时候用配置文件（`models.json` / `mcp.json`），什么时候写扩展？

## 一、`pi.registerProvider()`：两种注册形态

`ExtensionAPI.registerProvider()` 提供两个重载（`packages/coding-agent/src/core/extensions/types.ts`），并在需要撤回时配套 `pi.unregisterProvider(name)`：

1. **命名配置形态**：`pi.registerProvider(name: string, config: ProviderConfig)`
   - 只传 `baseUrl` / `headers`：为已有内置 provider 重定向端点或追加请求头，**保留其内置模型列表、认证与协议实现**。
   - 传 `models: ProviderModelConfig[]`：替换该 provider 的模型列表，支持混合操作类型：`type?: "chat"`、`type: "image"`（配合 `images` 实现）、`type: "classifier"`（配合 `classifiers` 实现）。注意 `models` 是完整元数据对象数组，不是字符串数组。
   - 可选 `oauth`（接入 `/login` 并将凭证写入 `~/.pi/agent/auth.json`）、`refreshModels(context)`（动态刷新目录）和 `streamSimple`（仅当无现成 API 协议可用时自定义流式传输）。
2. **原生 `Provider` 形态**：`pi.registerProvider(provider: Provider)`
   - 直接传入 `@earendil-works/pi-ai` 的完整 `Provider` 对象，拥有原生认证、模型过滤、动态发现、刷新与流式控制；Pi 仍会把 `models.json` 中的用户覆盖叠加在其上。

在扩展初始化期间调用的 `registerProvider()` 会排队并在上下文绑定时生效（支持 `async` 工厂函数，启动选模型与 `pi --list-models` 都能看到）；绑定后再调用则**立即生效**，无需 `/reload`。

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
    // 形式 A：仅重定向内置 provider 到企业网关
    pi.registerProvider("anthropic", {
        baseUrl: "https://gateway.example.com/anthropic",
        headers: { "X-Gateway-Key": "$GATEWAY_API_KEY" },
    });

    // 形式 B：注册兼容 OpenAI 协议的私有网关与模型
    pi.registerProvider("acme", {
        name: "Acme Gateway",
        baseUrl: "https://api.acme.example/v1",
        apiKey: "$ACME_API_KEY",
        api: "openai-completions",
        models: [
            {
                type: "chat",
                id: "acme-coder",
                name: "Acme Coder",
                label: "internal",
                rank: 0,
                reasoning: true,
                input: ["text"],
                cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
                contextWindow: 128000,
                maxTokens: 16384,
            },
        ],
    });
}
```

### 模型排序与标识：`rank` 与 `label`

`ProviderModelConfig` 支持 `rank` 与 `label`（见 `packages/coding-agent/src/core/provider-composer.ts` 与 `packages/coding-agent/docs/custom-provider.md`）：

- **`label`**：在 `/model` 与 `/scoped-models` 中显示在模型 ID 旁的简短注记（如 `preset`、`hf cache`），并参与模型搜索匹配。
- **`rank`**（默认 `0`，数值越小越靠前）：**跨全部 provider 共享同一标尺**，用于区分重复项或次选条目。`--list-models` 在各 provider 内按 `rank` 排序；模糊 `--model` 模式匹配到多个模型时优先选低 `rank`；搜索结果中较弱重复项可设更高 `rank` 退居其后。

### `@earendil-works/pi-schema` 校验体系

Pi 的模型与工具校验底层已统一到 `@earendil-works/pi-schema`：

- `packages/ai/src/providers/model-schema.ts` 与 `compat-schema.ts` 用 `pi-schema` 构建模型费用、思考等级映射、输入限制、prompt cache 寿命与 `ProviderCompat` 契约，并经 `packages/coding-agent/src/core/pi-ai-schemas.ts` 接入 `models.json` 与 `settings.json` 的发布 JSON Schema（`https://pi.dev/schemas/models.schema.json`）。
- 工具参数（无论是 `@earendil-works/pi-schema`、`typebox` 还是 MCP 提供的纯 JSON Schema）均由 `@earendil-works/pi-schema` 统一做类型强制转换与校验；`packages/ai` 发布的包本身不再重新导出 `Type`（扩展内如需使用 TypeBox 构建工具参数，应从 `typebox` 导入，或直接使用 `@earendil-works/pi-schema`）。
- `packages/coding-agent/src/core/model-runtime.ts` 在注册 provider 时会急切执行结构校验（`validateExtensionProvider`），无效注册立即抛错而不破坏已有配置。

## 二、`pi.registerVirtualModel()`：请求级动态路由

除物理模型外，扩展可通过 `pi.registerVirtualModel(model)` 注册**虚拟模型**（配套 `pi.unregisterVirtualModel(provider, id)`，见 `packages/coding-agent/docs/virtual-models.md`）：

- 用户在 `/model`、`--model` 或 `settings.json` 中选择单个虚拟条目（如 `router/auto` 及虚拟 `thinkingLevel`），实际发送前由 `route(request, ctx)` 为每次请求挑选物理 `(model, thinkingLevel)`。
- Pi 将**选择态**（`model_change`、`ctx.model`）与**派发态**（每条 assistant 消息记录真实物理 `provider`/`api`/`model`/`thinkingLevel`）分开记录，跨物理模型重放与费用统计保持准确。
- `route()` 收到 `reason`（`"user" | "continuation" | "retry" | "direct"`）、`previous`、`failed` 与分支级持久 JSON `state`（随会话树分叉、`/tree` 与压缩保留），还可调用 `ctx.modelRegistry.classify()` 用分类模型做路由决策。

```typescript
pi.registerVirtualModel({
    provider: "router",
    id: "auto",
    name: "Auto Router",
    thinkingLevels: ["low", "high"],
    route(request, ctx) {
        const sticky = request.failed ?? request.previous;
        if (request.reason !== "user" && sticky) {
            return { model: sticky.model, thinkingLevel: sticky.thinkingLevel ?? "medium" };
        }
        const id = request.thinkingLevel === "high" ? "claude-opus-5-5" : "claude-sonnet-4-5";
        return { model: ctx.modelRegistry.find("anthropic", id)!, thinkingLevel: "medium" };
    },
});
```

## 三、`pi.registerMcpServer()`：由扩展声明 MCP 服务器

扩展还可以为当前会话动态注册 MCP 服务器（配套 `pi.unregisterMcpServer(name)` 与 `pi.getMcpServers()`，见 `packages/coding-agent/docs/mcp.md`）：

```typescript
pi.registerMcpServer("jira", {
    url: "https://mcp.example.com/jira",
    exposure: "codemode",
    description: "Query and update Jira issues",
});
```

- 配置结构与 `mcp.json` 中 `mcpServers` 条目一致，由 `packages/coding-agent/src/core/mcp-servers.ts` 调用 `@earendil-works/pi-mcp`（基于 `@earendil-works/pi-schema` 的 `packages/mcp/src/config-schema.ts`）做严格校验。
- 注册不写入磁盘，每次加载时重新注册；若 `mcp.json` 中存在同名服务器，`mcp.json` 优先并覆盖扩展注册；独立 `pi mcp` 命令行不加载扩展，仅操作配置文件。
- 内置 `builtin:mcp`（或监听了 `mcp_servers_change` 的替代 MCP 扩展）负责连接已注册服务器。

## 配置文件 vs 扩展的选择矩阵

| 场景 | 推荐入口 | 原因 |
|---|---|---|
| 接入标准兼容 API 的静态端点或覆盖模型参数 | `~/.pi/agent/models.json` | 声明式 JSON + 官方 schema，零代码维护 |
| 需要动态模型发现（`refreshModels`）、自定义 `/login` OAuth 或自定义流式协议 | `pi.registerProvider()` | 需要可执行逻辑 |
| 按轮次、成本或分类器动态切物理模型 | `pi.registerVirtualModel()` | `models.json` 无法表达请求级路由与分支路由状态 |
| 静态的个人或项目 MCP 服务器 | `~/.pi/agent/mcp.json` / `.pi/mcp.json` | 支持 `pi mcp` CLI、`/mcp` 持久化开关与项目覆盖 |
| 依赖运行时计算或随扩展包捆绑的 MCP 服务器 | `pi.registerMcpServer()` | 随扩展生命周期生效，不污染用户 `mcp.json` |

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`registerProvider`、`unregisterProvider`、`registerVirtualModel`、`registerMcpServer`
- `packages/coding-agent/src/core/provider-composer.ts`、`model-runtime.ts`：模型合并、`rank`/`label` 与急切校验
- `packages/coding-agent/src/core/mcp-servers.ts`、`packages/mcp/src/config-schema.ts`：基于 `pi-schema` 的 MCP 配置校验
- `packages/coding-agent/docs/custom-provider.md`、`docs/virtual-models.md`、`docs/models-configuration.md`、`docs/mcp.md`
- `packages/coding-agent/examples/extensions/jev-router.ts`：完整虚拟模型路由示例
- `.pi/skills/add-llm-provider.md`：向 monorepo 新增内置 LLM provider 的完整 checklist

## 最小例证

**例证 1（最小端点重定向）**：只写 6 行 `pi.registerProvider("anthropic", { baseUrl: "https://gateway.example.com/anthropic" })` 即可让所有内置 Anthropic 模型走企业网关，同时完整继承内置模型目录、缓存寿命和兼容配置。

**例证 2（扩展注册 MCP + 默认 `codemode`）**：扩展调用 `pi.registerMcpServer("internal-docs", { url: "https://docs.example.com/mcp" })`，启动后自动并入 `/mcp` 列表并按默认 `codemode` 暴露，不把全量工具 schema 塞进系统提示。

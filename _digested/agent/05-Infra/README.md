# 05-Infra：基础设施层（AI / Auth / Telemetry / TUI）

## 先说你一定会踩的坑

读 Agent 运行时时，很多人把模型协议、OAuth 刷新、链路追踪和终端渲染当成“主循环顺手调一下的外围胶水”。真到嵌入式宿主、分布式 Durable Worker 或 50,000 行长转录本交互里才会发现：**这四件事如果耦进主流程，任何一个重型 SDK、一次取消中的 token 刷新、一个全局 current-span 或一次全量重绘，都会直接拖垮整套系统**。

`05-Infra` 把支撑 `Agent / CLI` 与 `Chord / Durable` 双栈的四个底座拆开：`packages/ai`（三层解耦的 API / Catalog / Auth）、`packages/telemetry`（零依赖回调式追踪契约）、`packages/tui`（自研行级差分渲染引擎）以及 `coding-agent` 现代核心与三轨分发面。

![05-Infra 基础设施层地图：支撑双栈的四个底座](figures/infra-overview.svg)

## 核心判断与边界

- **启动零重型依赖是硬纪律**：导入 `pi-ai` 或 `pi-ai/models` 不加载任何第三方 provider SDK；19 个 wire API 与 10 路 OAuth 流程全部按需动态 `import()`。
- **双栈共享底座但不互拖依赖**：`pi-schema` 与 `pi-telemetry` 是共享底层；`coding-agent` 不依赖 `chord` / `durable`，也不自动构造 `TelemetryContext`（须由嵌入宿主注入）。
- **认证收敛为单一 `ModelAuth` 与 `ModelRuntime`**：外部只关心 `{ apiKey?, headers?, baseUrl? }`；应用层用 `ModelRuntime` 统一替代旧 `authStorage + modelRegistry`，`ModelRegistry` 退居扩展兼容 facade。
- **终端 UI 不是 React/Ink**：`packages/tui` 是自研行级差分框架，靠 `readonly string[]` 引用复用、`CSI 2026` 同步输出与双屏可互换接口扛住长会话流式渲染。

> 想按专题查分工、阅读顺序与边界？继续往下看 **深水区**。

---

## 深水区：专题分工与阅读路径

### 一句话定位

`packages/ai` 是 pi-mono 的 LLM 抽象层，将 wire-protocol streaming（`api/`）、模型目录（`providers/` + `catalog/`）与凭证解析（`auth/`）解耦为独立子系统；`packages/telemetry` 则为 `ai`、`chord` 与 `durable` 提供 vendor-neutral 的追踪与指标契约。

> **基线概览（v1.10.0）**：`packages/ai` 按三层拆分——`api/`（**56 文件 / 19 个 `.lazy.ts` adapter**）、`providers/`（由 `packages/ai/catalog/` 生成的模型目录）、`auth/`（**20 文件 / 10 路 provider OAuth 流程**）——并配套 **client identity**、`cache-warming.ts` 与跨包 **telemetry**（`packages/telemetry`，ai / chord / durable 共用）。

### 专题分工

| 文件 | 回答什么问题 |
|------|-------------|
| [5.1_AI_API_Layer.md](./5.1_AI_API_Layer.md) | 19 个 lazy API adapter（11 chat + 3 image + 5 classifier）的契约是什么？`packages/ai/catalog/`、`cache-warming.ts`、增量 tool-call 解析与 client identity 如何工作？ |
| [5.2_AI_Auth_Subsystem.md](./5.2_AI_Auth_Subsystem.md) | `auth/`（20 文件）如何通过 `CredentialStore`、`resolveProviderAuth()` 与 10 路 provider OAuth 流程屏蔽认证差异？ |
| [5.3_Telemetry_Layer.md](./5.3_Telemetry_Layer.md) | `packages/telemetry` 的 span / metric / link / propagation 契约是什么？ai / chord / durable 三包如何接入？ |
| [5.4_TUI_and_Modern_CLI_Surfaces.md](./5.4_TUI_and_Modern_CLI_Surfaces.md) | `@earendil-works/pi-tui` 差分渲染/原生 N-API/OSC 协议，以及 `coding-agent` 4 个内置扩展、现代 `src/core/` 模块与 `install-lock`/Nix/Bun 发行面如何协作？ |

### 推荐阅读顺序

1. 先读 [2.3_LLM_Bridge.md](../02-Runtime/2.3_LLM_Bridge.md) 了解运行时如何通过 `streamSimple` 接入 AI 层
2. 再读 [5.1_AI_API_Layer.md](./5.1_AI_API_Layer.md) 理解 API adapter、catalog 与 cache warming 架构
3. 需要追踪 AI 请求或接入宿主 telemetry 时读 [5.3_Telemetry_Layer.md](./5.3_Telemetry_Layer.md)
4. 最后读 [5.2_AI_Auth_Subsystem.md](./5.2_AI_Auth_Subsystem.md) 理解 credential 生命周期与 OAuth 架构
5. 想补齐终端渲染引擎（`packages/tui`）、4 个内置扩展与 `install-lock`/Nix 发行链路时读 [5.4_TUI_and_Modern_CLI_Surfaces.md](./5.4_TUI_and_Modern_CLI_Surfaces.md)

### 边界

- 不逐文件解释 56 个 API 模块的协议细节——只讲架构模式、契约与关键跨 provider 共享机制
- 不逐一展开每个 provider 的静态模型列表——生成源与构建规则见 `packages/ai/catalog/README.md`
- 不讲 TUI 中的 OAuth login UI——只讲 auth 子系统的接口、并发模型和 OAuth 流程架构

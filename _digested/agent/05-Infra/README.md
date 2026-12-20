# 05-Infra：AI 基础设施层

> **v1.10.0 概览**：`packages/ai` 按三层拆分——`api/`（**56 文件 / 19 个 `.lazy.ts` adapter**）、`providers/`（由 `packages/ai/catalog/` 生成的模型目录）、`auth/`（**20 文件 / 10 路 provider OAuth 流程**）——并配套 **client identity**、`cache-warming.ts` 与跨包 **telemetry**（`packages/telemetry`，ai / chord / durable 共用）。

## 一句话定位

`packages/ai` 是 pi-mono 的 LLM 抽象层，将 wire-protocol streaming（`api/`）、模型目录（`providers/` + `catalog/`）与凭证解析（`auth/`）解耦为独立子系统；`packages/telemetry` 则为 `ai`、`chord` 与 `durable` 提供 vendor-neutral 的追踪与指标契约。

## 专题分工

| 文件 | 回答什么问题 |
|------|-------------|
| [5.1_AI_API_Layer.md](./5.1_AI_API_Layer.md) | 19 个 lazy API adapter（11 chat + 3 image + 5 classifier）的契约是什么？`packages/ai/catalog/`、`cache-warming.ts`、增量 tool-call 解析与 client identity 如何工作？ |
| [5.2_AI_Auth_Subsystem.md](./5.2_AI_Auth_Subsystem.md) | `auth/`（20 文件）如何通过 `CredentialStore`、`resolveProviderAuth()` 与 10 路 provider OAuth 流程屏蔽认证差异？ |
| [5.3_Telemetry_Layer.md](./5.3_Telemetry_Layer.md) | `packages/telemetry` 的 span / metric / link / propagation 契约是什么？ai / chord / durable 三包如何接入？ |
| [5.4_TUI_and_Modern_CLI_Surfaces.md](./5.4_TUI_and_Modern_CLI_Surfaces.md) | `@earendil-works/pi-tui` 差分渲染/原生 N-API/OSC 协议，以及 `coding-agent` 4 个内置扩展、现代 `src/core/` 模块与 `install-lock`/Nix/Bun 发行面如何协作？ |

## 推荐阅读顺序

1. 先读 [2.3_LLM_Bridge.md](../02-Runtime/2.3_LLM_Bridge.md) 了解运行时如何通过 `streamSimple` 接入 AI 层
2. 再读 [5.1_AI_API_Layer.md](./5.1_AI_API_Layer.md) 理解 API adapter、catalog 与 cache warming 架构
3. 需要追踪 AI 请求或接入宿主 telemetry 时读 [5.3_Telemetry_Layer.md](./5.3_Telemetry_Layer.md)
4. 最后读 [5.2_AI_Auth_Subsystem.md](./5.2_AI_Auth_Subsystem.md) 理解 credential 生命周期与 OAuth 架构
5. 想补齐终端渲染引擎（`packages/tui`）、4 个内置扩展与 `install-lock`/Nix 发行链路时读 [5.4_TUI_and_Modern_CLI_Surfaces.md](./5.4_TUI_and_Modern_CLI_Surfaces.md)

## 边界

- 不逐文件解释 56 个 API 模块的协议细节——只讲架构模式、契约与关键跨 provider 共享机制
- 不逐一展开每个 provider 的静态模型列表——生成源与构建规则见 `packages/ai/catalog/README.md`
- 不讲 TUI 中的 OAuth login UI——只讲 auth 子系统的接口、并发模型和 OAuth 流程架构

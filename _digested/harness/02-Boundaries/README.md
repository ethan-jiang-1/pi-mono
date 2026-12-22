# 02-Boundaries — 扩展的边界：四条短板，以及"吸纳新东西"的真实代价

## 本节的立场

"结构优秀"和"能安全吸纳陌生人的东西"是两件事。本节用一个统一的分辨器看待每条短板：

**先分清楚"自用扩展"和"吸纳陌生插件"两种诉求，再下结论。** 对前者 pi 已经很成熟；对后者，四条边界各自卡一个环节。

## 篇章

| 篇 | 短板 | 卡住"吸纳陌生东西"的哪个环节 |
|---|---|---|
| [2.1_no_sandbox.md](./2.1_no_sandbox.md) | 无默认沙箱，扩展 = 宿主进程同等权限 | 安全（`pi install` 一个包 ≈ 执行其任意代码） |
| [2.2_no_interop_protocol.md](./2.2_no_interop_protocol.md) | 互操作：MCP 客户端已采纳（`packages/mcp` 含 `2026-07-28` 无状态协议 + 可替换 `builtin:mcp` 扩展），ACP 仍缺席，扩展仍是唯一 authoring 面 | 互操作（MCP server 可即插即用；ACP 与跨 harness 插件协议仍缺） |
| [2.3_agent_lane_contract_first.md](./2.3_agent_lane_contract_first.md) | 内层 harness 已迁至独立包 `@earendil-works/pi-durable`，并由 `apps/roam`、`apps/p2` 与 `packages/env` 真实消费；但 `coding-agent` 零依赖，且 `durable` 自述 Experimental | 二次开发（双栈并行；durable 能跑且有真实应用，但无稳定 API 契约） |
| [2.4_no_version_contract.md](./2.4_no_version_contract.md) | 无显式 extension API 版本/兼容契约 | 稳定（上游 breaking 演进时第三方静默失效） |

## 写作定调（本节专属，叠加在 `../README.md` 之上）

- **每条短板必做"severity 分层"**：对"自用"是什么级别、对"吸纳陌生人"是什么级别，不能一概而论。
- **每条短板必问"缓解路径"**：pi 有没有留出口（哪怕是 opt-in 的 example）、留了口但为什么不是默认。
- 硬事实（源码可核）与评价（判断）分开标；机制回指 `../../agent/` 与 `../01-Architecture/`。

---

## 版本史

> 本节回答 `harness/` 的第二个问题：**好不好扩展，边界在哪。** [01-Architecture](../01-Architecture/README.md) 证明了"结构优秀"，本节专门讲**反方向**——哪些能力"理论上能做，但没护栏 / 没契约 / 只挂在 experimental 路径上"，避免高估 pi 的开放度。
>
> **2026-09-10 基线升到 `v0.85.1`：2.3 整篇重写。** 它原来的短板论断（内层 harness 是半成品）被 upstream 反证——`UnavailableRegistry`/`HarnessNotImplemented`/`coding-agent/src/server/` 全部不存在，22 个公开方法只剩 `watchSession` 一个 stub。边界**没有消失，而是上移了一层**：从"能不能跑"变成"跑在谁的路径上、有没有兼容承诺"。
>
> **v1.0.0（2026-10-02，见 [`_change_log/0007`](../../_change_log/0007-v0.86.1-to-v1.0.0.md)）**：2.2 重写为"MCP 采纳与互操作"——MCP 客户端已落地（`packages/mcp` + 内置扩展），ACP 仍缺席；2.3 的内层 harness 整体移出 pi-agent-core、由独立包 `packages/durable` 事实承接。两条短板都换了位置，详见各篇。

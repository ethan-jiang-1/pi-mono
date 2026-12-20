# experimental server 栈的移除（v1.2.0）

## 本页状态：历史删除记录（归档）

> 本页为 v1.2.0 历史删除记录，仅用于追溯「早期 experimental server 栈为何被整体移除」，不描述当前架构。当前多进程应用栈与持久层请分别读 [`chord.md`](./chord.md) 与 [`durable-and-storage.md`](./durable-and-storage.md)。

<!-- archive -->

本页此前描述 `packages/server`（薄路由层）、`packages/protocol`（CBOR 协议线）、`packages/client`（传输中立客户端）与 `packages/coding-agent/src/experimental/services/` 组成的**远程会话产品线**：多进程架构下 TUI 通过 chord 服务订阅 replicated `Transcript`，session worker 持 Harness + SQLite。

**该产品线在 v1.2.0 被整体删除**，本页原引用的每一个路径都已不存在：

| 原引用路径 | v1.2.0 状态 |
|---|---|
| `packages/server/`（含 `src/types.ts`、`session-router.ts`、`server.ts`、`errors.ts`、`transports/unix/`） | 删除 |
| `packages/protocol/`（`src/protocol.ts`，`PROTOCOL_VERSION = 8`） | 删除 |
| `packages/client/` | 删除 |
| `packages/coding-agent/src/experimental/services/`（README 与全部切片） | 删除 |
| `packages/coding-agent/src/experimental/session-catalog.ts`、`session-worker.ts` | 删除 |
| `packages/coding-agent/src/experimental/durable/`（durable TUI） | 删除 |
| `packages/chord/src/facets/host.ts`（`FacetHost.reload()`） | 删除（chord2 重写，随后 v1.5.1 又整体替换为 Chord v2） |

删除提交：`7472cda0d` — *remove the experimental server stack and the client, protocol, and server packages*，**161 文件、+32/−21,561 行**。`packages/coding-agent/src/experimental/` 目录彼时仅剩无关文件 `source-resolver.ts`。

## 为什么整页作废而不是局部更新

原页面的论证结构建立在三个当时成立的设定上，三个都不再成立：

1. **多进程是这套架构的存在理由**。原页结尾自己指出「durable TUI 入口是单进程版同一套事实层，说明这层架构不强制多进程」——v1.2.0 上游的选择是先收敛，整个 `experimental/durable/` TUI 一并删除，而不是保留两条产品线。
2. **chord 是「语言」，server 是「交换机」**。`packages/server` 依赖 `@earendil-works/chord` + `@earendil-works/pi-protocol`；`pi-protocol` 删除后 server 无传输契约可用。
3. **业务语义在 `experimental/services/`**。该目录连同其 README（原页称之为「能力缺口的权威清单」）整体消失，「被删能力清单」里的 navigate/nextRun/resume/subagents/transcript 分页等待重设计项随之失去载体。

因此本页原结论（协议栈形状、SessionRouter fencing、worker/sqlite 布局、切片表）全部作废，不能靠改链接修复。

## 彼时 chord 的过渡重写（v1.2.0 → v1.5.0，随后已于 v1.5.1 删除）

`packages/chord` 在 v1.2.0 区间经历了 chord2 重写（`0104fef1e` — *replace the facet and service runtime with the chord2 host runtime*，85 文件、+14,743/−8,921）：

- `src/facets/host.ts` 的 facet/service 运行时被当时 `src/host.ts` 的 **typed host runtime** 取代；`src/` 变平（`contract.ts`、`record.ts`、`reload.ts`、`registry.ts`、`remote.ts`、`websocket.ts` 等），`./facets` 与 `./bundler` 子路径移除。
- 新增彼时的 `docs/{guide,spec,tutorial}.md` 与 `CHANGELOG.md`；删除 `PLANNING.md`。
- 消费者收窄：`packages/coding-agent` 自 v1.2.0 起不再依赖 chord。
- **后续演进**：v1.2.0 引入的这套 chord2（即后续称作 v1 的 `src/host.ts` 与 `docs/spec.md`）已在 v1.5.1 随 Chord v2 转正而被整体删除；现行唯一运行时与设计规范见 [`chord.md`](./chord.md)。

## 对扩展作者的历史结论

- **不要引用被删 server 栈**：`packages/{server,protocol,client}` 与 `PI_EXPERIMENTAL=1 ./pi-test.sh server` 入口及其环境变量（`PI_SERVER_DIR`、`PI_SERVER_ID`）均已永久移除。
- **扩展面对的是进程内扩展点**，不是这套远程服务订阅（`ExtensionAPI`、工具注册、`ctx.hasUI` 等机制与被删栈无关）。
- **durable 与 chord 仍是独立发布包**：durable 是被删栈所依赖持久化层中唯一存活的部分，chord 则已演进为独立的 Chord v2 运行时。

<!-- /archive -->

## 锚点

- 删除提交：`7472cda0d`（`git show 7472cda0d --stat`）
- 历史过渡重写提交：`0104fef1e`（`git show 0104fef1e --stat`）
- 当前 Chord v2 入口（替代已删除的 v1 宿主与旧规范）：[`packages/chord/package.json`](../../packages/chord/package.json)、[`packages/chord/README.md`](../../packages/chord/README.md)、[`packages/chord/docs/design.md`](../../packages/chord/docs/design.md) 与 [`chord.md`](./chord.md)
- 当前包目录：[`packages/`](../../packages/)
- 状态：**本页为 v1.2.0 历史删除记录，不描述现行机制**；引用时只用于追溯「什么被删了、为什么」。

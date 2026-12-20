# Part A：零仪式极速开发循环

多数框架开发插件的第一道门槛不是业务逻辑，而是仪式感：`tsconfig.json`、打包器、`npm link`、改一行重启一次进程。在 Pi 里，**一个导出了默认工厂函数的 `.ts` 文件就是合法扩展**——内置 `jiti` 加载器直接执行源码，配合 `-e` 与 `/reload` 可以把“改代码 → 验效果”压到 3 秒内，且不丢失当前会话上下文。

![Pi 扩展的三秒开发循环与离线测试晋级路径](figures/first-ext-dev-loop.svg)

**先记住 4 个核心判断**：

- **零编译不等于可以顶层起长资源**：工厂函数在 `--list-models` 等非会话命令中也会执行；定时器、子进程、Socket 必须延到 `session_start` 启动并在 `session_shutdown` 幂等清理。
- **`/reload` 会让旧运行时硬失效**：Pi 先发 `session_shutdown` 并调用 `oldRunner.invalidate()`，再清缓存重执行工厂，但当前对话分支完整保留。
- **Pi 没有全局调试开关 env**：排查依靠 `--no-extensions`（隔离冲突）、`--mode json -p`（观测工具流）、`--mode rpc`（程序化对话框调试）与 `provider-payload.ts` 等官方扩展。
- **TUI 下禁止 `console.log` / `console.error`**：交互模式下直接写 stdout/stderr 会破坏画面；非交互 `json`/`rpc` 模式下则应把临时日志写到 stderr 或本地文件。

---

## 深水区：最小工厂、热重载细节与排障手段

Pi 内置了基于 `jiti` 的实时 TypeScript 模块加载器（见 `packages/coding-agent/src/core/extensions/loader.ts`），支持直接加载未编译的 `.ts` 源码，并通过宿主虚拟模块 / 别名自动映射 Pi 核心包与 `typebox`，配合 `/reload` 实现运行时热重载。

## 1. 核心心智：无需编译，一个 `.ts` 即插件

任何一个导出了默认工厂函数（同步或 `async`）的 TypeScript 文件，就是一个合法的 Pi 扩展：

```typescript
// my-first-ext.ts
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	pi.registerCommand("ping", {
		description: "测试扩展是否存活",
		handler: async (_args, ctx) => {
			ctx.ui.notify("pong! 扩展正常运行", "info");
		},
	});
}
```

你不需要 `npm run build`，也不需要给它专门建一个 `package.json`。

> **注意长生命周期资源**：扩展工厂在 `--list-models` 等不会启动会话的命令中也会执行。不要在工厂顶层启动定时器、子进程、Socket 或文件监听器——把它们延迟到 `session_start` 启动，并在 `session_shutdown` 中做幂等清理。

---

## 2. 三秒极速调试循环（The 3-Second Loop）

### 第一步：临时挂载运行

使用 CLI 的 `-e`（`--extension`）参数，把你的源码文件临时挂载到 pi 进程中：

```bash
pi -e ./my-first-ext.ts
```

> **提示**：`-e` 属于临时会话加载（`scope: "temporary"`），不会写入 `~/.pi/agent/settings.json` 或项目 `.pi/settings.json`。退出即卸载。

### 第二步：修改代码并实时热重载（无需重启）

在编辑器中修改 `my-first-ext.ts` 的逻辑。切换回 Pi 的交互界面，直接输入并回车：

```text
/reload
```

**背后发生了什么**（见 `packages/coding-agent/src/core/agent-session.ts` 的 `reload()` 与 `resource-loader.ts`）：

1. 旧扩展运行时收到 `session_shutdown`（`reason: "reload"`）并被标记为失效（`oldRunner.invalidate()`）；
2. `DefaultResourceLoader` 清除扩展模块缓存（`clearExtensionCache()`）并重新读取磁盘上的最新代码与配置；
3. 重新执行工厂函数、绑定新运行时、触发 `session_start`（`reason: "reload"`）与 `resources_discover`（`reason: "reload"`）；
4. **当前的会话上下文、对话历史与所在分支完整保留**。

---

## 3. 故障排查与排障利器

Pi 没有全局调试开关环境变量（完整环境变量清单见 `packages/coding-agent/docs/environment-variables.md`）。真实开发与排障依靠以下几套官方机制组合：

### 1. 排除干扰与最小隔离：`--no-extensions`

怀疑是扩展冲突导致工具或命令异常时，先跑纯净核确认基准行为：

```bash
# 跳过用户全局、项目本地与全部内置扩展（含 builtin:mcp/codemode/tool-search/llama.cpp）
pi --no-extensions

# 仅加载待测单文件，隔绝其它扩展干扰
pi --no-extensions -e ./my-first-ext.ts

# 若待测扩展依赖内置 MCP，可显式带回单个内置扩展
pi --no-extensions -e builtin:mcp -e ./my-first-ext.ts
```

### 2. 非交互事件流观测：`--mode json` 与 `-p`

想在脚本或终端里完整看到扩展加载后的消息流、工具调用参数与返回值，用 JSONL 事件流模式跑一轮单次提示：

```bash
pi --mode json -p "调用我的自定义工具查一下状态" -e ./my-first-ext.ts
```

stdout 会逐行输出结构化 JSONL 事件（见 `packages/coding-agent/docs/json.md`），便于配合 `jq` 快速验证工具是否注册成功、参数校验是否报错、钩子是否触发。

### 3. 协议级交互调试：`--mode rpc`

需要以程序化方式验证 `ctx.ui.select` / `ctx.ui.confirm` / `ctx.ui.input` 对话框或自定义命令时，用 RPC 模式启动：

```bash
pi --mode rpc -e ./my-first-ext.ts
```

RPC 模式通过 stdin/stdout 收发 JSONL 命令与事件（`ctx.hasUI` 为 `true`，`ctx.mode` 为 `"rpc"`，见 `packages/coding-agent/docs/rpc.md`）。

### 4. 扩展内部可观测手段（按运行模式区分）

- **交互式 TUI 模式（`ctx.mode === "tui"`）**：
  - 优先用 `ctx.ui.notify("消息", "info" | "warning" | "error")` 或 `ctx.ui.setStatus(key, text)` 观察状态；
  - 需要落盘查看详细结构化数据时，写入本地临时日志文件或用 `pi.appendEntry()` 配合 `pi.registerEntryRenderer()` 渲染到会话视图；
  - **避免直接 `console.log` / `console.error`**：交互模式下直接向终端流写文本会破坏 TUI 画面布局。
- **非交互模式（`-p` / `--mode json` / `--mode rpc`）**：
  - stdout 在 `json`/`rpc` 模式下被协议帧独占，临时调试日志应输出到 `console.error(...)`（stderr）或写入日志文件。
- **排查模型请求载荷与原始流**：
  - 直接临时挂载官方调试扩展 `packages/coding-agent/examples/extensions/provider-payload.ts`（监听 `before_provider_request` / `after_provider_response`）或 `packages/coding-agent/examples/extensions/debug-provider.ts`（监听 `provider_stream_event`）。
- **排查 MCP 相关问题**：
  - 运行 `pi mcp list` 验证 `~/.pi/agent/mcp.json` / `.pi/mcp.json` 与服务连接，或在会话内使用 `/mcp` 查看错误详情；服务端日志保存在 `~/.pi/agent/mcp.log`。

---

## 4. 扩展生命周期的就位路径

完成原型开发、决定持久生效时，按作用域放入对应目录（均可随 `/reload` 热重载）：

1. **仅在当前项目生效**：
   移动至 `./.pi/extensions/my-first-ext.ts`（可纳入项目 git 仓库；项目首次打开需通过 project trust 确认）。
2. **在当前机器所有项目生效**：
   移动至 `~/.pi/agent/extensions/my-first-ext.ts`。
3. **分发给团队或开源社区**：
   升级为 Pi Package（参见 [engineering-and-testing.md](engineering-and-testing.md) 与 [`08_extension_vs_package/`](../08_extension_vs_package/answer.md)）。

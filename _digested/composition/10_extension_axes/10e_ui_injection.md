# 10e. 轴 5：注入/修改 UI 与渲染

扩展做功能很容易，做界面却常翻车：一是在 `print`/`json`/`rpc` 非交互模式下直接调 TUI 组件崩溃，二是硬编码键位提示或绕过会话账本篡改 transcript。这条轴解决的是**在不破坏核心渲染契约的前提下，安全扩展 TUI 槽位**。

- **按侵入度选槽位**：轻提示用 `setStatus` / `notify` / `setWidget`，交互确认用阻塞对话框或 `custom` overlay，深度定制才接 `setEditorComponent`、`registerToolRenderer` 或 `registerMarkdownTransformer`。
- **调用前先检查运行模式**：`ctx.hasUI` 在 TUI 与 RPC 下为 `true`，但自定义 TUI 组件与原始终端输入仅在 `ctx.mode === "tui"` 有效。
- **键位提示走 `context.keyText()` / `keyHint()`**：不要直接 import 全局键表；自定义消息内容走 `sendMessage` / `appendEntry` + 渲染器。

## 用户问题

Pi 的 TUI 有状态栏、输入框、对话区、工具块与叠加层。Extension 到底能改哪些 UI 区域？不能改哪些？在非交互模式（print / JSON / RPC）下怎么安全降级？

## 可定制的 UI 与渲染能力

`ExtensionUIContext`（`ctx.ui`）与 `ExtensionAPI` 的渲染注册方法（`packages/coding-agent/src/core/extensions/types.ts`）覆盖了交互界面的主要扩展槽位：

### 1. Widget（输入框上方/下方组件）

`ctx.ui.setWidget(key, contentOrFactory, options?)` 在输入框上方（默认 `placement: "aboveEditor"`）或下方（`"belowEditor"`）放置文本行或自定义 TUI `Component`，传入 `undefined` 清除：

```typescript
import { Text } from "@earendil-works/pi-tui";

ctx.ui.setWidget("my-status", (_tui, theme) => {
    return new Text(theme.fg("accent", "Current task: fixing login bug"), 1, 0);
});
```

**用例**：`.pi/extensions/prompt-url-widget.ts` 显示 PR/Issue/Advisory 标题与链接；`plan-mode` 显示待办进度。

### 2. Status（底部状态栏条目）

`ctx.ui.setStatus(key, text)` 按 `key` 设置底部状态栏中的一段文字（**两个参数**，传入 `undefined` 清除该 key）：

```typescript
ctx.ui.setStatus("read-only", ctx.ui.theme.fg("warning", "READ-ONLY MODE"));
// 清除：
ctx.ui.setStatus("read-only", undefined);
```

### 3. Notification（瞬态提示）与工作指示器

- `ctx.ui.notify(message, type?)`：显示 `"info" | "warning" | "error"` 瞬态提示，不打断输入。
- `ctx.ui.setWorkingMessage(message?)`、`setWorkingVisible(visible)`、`setWorkingIndicator({ frames?, intervalMs? })`、`setHiddenThinkingLabel(label?)`、`setTitle(title)`：定制流式等待动画、隐藏思考块标签与终端窗口标题。

### 4. 对话框与自定义焦点组件 / Overlay

- **阻塞式对话框**：`ctx.ui.select(title, options, opts?)`、`confirm(title, message, opts?)`、`input(title, placeholder?, opts?)`、`editor(title, prefill?)`，支持 `timeout` 倒计时、`AbortSignal` 取消和 `blockedKind`（上报 OSC 7501 程序阻塞状态），并触发 `ui_prompt_start` / `ui_prompt_end` 事件。
- **自定义组件与叠加层**：`ctx.ui.custom(factory, { overlay?, overlayOptions?, onHandle?, blocked? })` 可渲染独占焦点组件或浮层。

### 5. 编辑器、自动补全、Header/Footer 与主题

- `ctx.ui.setEditorComponent(factory | undefined)`（继承 `CustomEditor` 实现 Vim 模式等自定义编辑器）、`ctx.ui.addAutocompleteProvider(factory)`、`getEditorText()` / `setEditorText()` / `pasteToEditor()`。
- `ctx.ui.setHeader(factory | undefined)`、`ctx.ui.setFooter(factory | undefined)`（通过 `ReadonlyFooterDataProvider` 获取 git 分支与扩展状态）。
- `ctx.ui.theme`、`getAllThemes()`、`getTheme(name)`、`setTheme(nameOrTheme)`、`onTerminalInput(handler)`、`getToolsExpanded()` / `setToolsExpanded(expanded)`。

### 6. 消息、Entry、工具与 Markdown 渲染管线（`pi.*`）

- `pi.registerMessageRenderer(customType, renderer)`：定制 `CustomMessageEntry` 的展示。
- `pi.registerEntryRenderer(customType, renderer)`：定制 `CustomEntry`（不入 LLM 上下文）的展示。
- `pi.registerToolRenderer(resolver)`：按责任链（`next()`）定制任意工具调用与结果的渲染，包括未注册或内置工具。
- `pi.registerMarkdownTransformer(transformer, { messageTypes? })`：在交互渲染前变换 Markdown（默认覆盖 `"user"`、`"assistant"`、`"assistant-thinking"`，还可选 `"custom"`、`"summary"`、`"changelog"`）。

## 真正的边界与运行模式守卫

| 约束点 | 说明 |
|---|---|
| 运行模式差异（`ctx.mode` / `ctx.hasUI`） | `ctx.mode` 为 `"tui" \| "rpc" \| "json" \| "print"`。`ctx.hasUI` 在 TUI 与 RPC 模式下为 `true`（支持对话框），但自定义 TUI 组件与原始终端输入仅在 `ctx.mode === "tui"` 下有效，扩展必须先检查守卫再调用 |
| 不能绕过会话账本伪造对话历史 | 扩展应通过 `pi.sendMessage()` / `pi.appendEntry()` / `pi.registerMessageRenderer()` 呈现自定义内容，而不是直接篡改核心 transcript 渲染状态 |
| 键位提示不要直接 import 全局表 | 工具与消息渲染器应通过 `context.keyText()` / `context.keyHint()`（`KeybindingHints`）读取宿主实际生效的键绑定 |

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`ExtensionUIContext`、`ExtensionMode`、`registerMessageRenderer`、`registerEntryRenderer`、`registerToolRenderer`、`registerMarkdownTransformer`
- `packages/coding-agent/docs/extensions.md`：[Custom UI](../../../packages/coding-agent/docs/extensions.md#custom-ui) 与 [Mode Behavior](../../../packages/coding-agent/docs/extensions.md#mode-behavior)
- `.pi/extensions/prompt-url-widget.ts`、`.pi/extensions/tps.ts`、`packages/coding-agent/examples/extensions/plan-mode/index.ts`

## 最小例证

**例证 1（10 行加一个受守卫保护的 widget 与 status）**：

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";

export default function (pi: ExtensionAPI) {
    pi.on("session_start", (_event, ctx) => {
        if (ctx.mode !== "tui") return;
        ctx.ui.setStatus("hello", ctx.ui.theme.fg("accent", "hello active"));
        ctx.ui.setWidget("hello", (_tui, thm) => new Text(thm.fg("accent", "Hello from extension!"), 1, 0));
    });
}
```

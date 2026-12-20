# 10c. 轴 3：快捷键

自定义操作想做得顺手，容易顺手绑一堆热键，结果跟终端或 Pi 内置键表撞车。这条轴的核心两难是**区分“改内置键位”与“给新扩展行为绑键”**，并克制快捷键数量。

- **改内置动作 → `~/.pi/agent/keybindings.json`**：纯声明配置，重新映射 `tui.*` / `app.*`（配合 `keybindings.schema.json`）。
- **给扩展新行为绑键 → `pi.registerShortcut()`**：适合高频开关型动作（如切换 plan/readonly 模式或面板显隐）。
- **低频或带参数的操作走 `/命令`（轴 1）**：避免把宝贵的组合键浪费在偶发功能上。

## 用户问题

Pi 的 TUI 内置了一套可配置的编辑器与应用快捷键（可在 `~/.pi/agent/keybindings.json` 覆盖，按 `/hotkeys` 查看当前绑定）。如果我想给自定义扩展操作绑定快捷键，怎么注册？哪些操作适合快捷键？

## 是什么

`pi.registerShortcut(shortcut: KeyId, options)` 为交互模式注册一个快捷键绑定（定义于 `packages/coding-agent/src/core/extensions/types.ts`）：

```typescript
pi.registerShortcut("ctrl+alt+f", {
    description: "Toggle focus mode",
    handler: async (ctx) => {
        ctx.ui.notify("Toggled focus mode", "info");
    },
});
```

**和 `keybindings.json` 的区分**：

- **`~/.pi/agent/keybindings.json`**（见 [keybindings.md](../../../packages/coding-agent/docs/keybindings.md)）：重新映射内置 TUI 动作（`tui.*`）和应用动作（`app.*`），属于纯声明配置，支持官方 schema `https://pi.dev/schemas/keybindings.schema.json`。
- **`pi.registerShortcut()`**：为扩展自己的新行为绑定快捷键（无需修改内置键表）。

## 什么场景需要快捷键

| 场景 | 已有方式 | 需要扩展注册的 |
|---|---|---|
| 换模型 / 循环模型 | 内置 `app.model.select` / `cycleForward` | 无需注册（可在 `keybindings.json` 改键） |
| 外部编辑器写 prompt | 内置 `app.editor.external`（默认 `Ctrl+G`） | 无需注册 |
| 展开/折叠工具输出、切换 thinking | 内置 `app.tools.expand` / `app.thinking.toggle` | 无需注册 |
| 切换自定义只读/计划模式 | 无 | 如 `ctrl+alt+p`（plan-mode 示例） |
| 开关自定义 widget 或状态面板 | 无 | 如 `ctrl+alt+w` |

**经验法则**：快捷键适合高频开关型操作（模式切换、面板显隐）；低频或带参数的操作优先注册 `/命令`（轴 1），避免与终端或内置快捷键冲突。

## 锚点

- `packages/coding-agent/src/core/extensions/types.ts`：`registerShortcut`、`KeybindingHints`
- `packages/coding-agent/docs/keybindings.md`：内置动作 ID 与 `keybindings.json` 格式
- `packages/coding-agent/examples/extensions/plan-mode/index.ts`：`registerShortcut` 注册 `ctrl+alt+p`

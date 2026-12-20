# 答案：pi-mono TUI 快捷键

## 先说你一定会碰到的困惑

改了 `~/.pi/agent/keybindings.json` 却发现某些快捷键没生效，或者把 `Home`/`End` 绑给滚动后编辑器行首跳转没了？原因往往不在配置语法，而在 pi-mono 把键位拆成了 **`tui.*` 与 `app.*` 两层默认表**，并让按键按固定优先级穿过扩展拦截、上下文守卫与动作分发——**一旦哪处代码硬编码了 `matchesKey()`，用户改键就会被直接绕过**。

![pi-mono TUI 快捷键配置合并与分发链路](figures/keybinding-dispatch.svg)

## 核心判断与边界

- **两层解耦，统一走 SDK**：pi-mono 的 TUI 由自研终端差分渲染库 `packages/tui`（运行依赖仅 `get-east-asian-width`、`marked`、`marked-cjk-friendly`，不依赖 React/Ink 类框架）驱动，它是 SDK 的 **consumer**——所有 `app.*` 快捷键最终都调用 `AgentSession` 的方法；默认键位分 `tui.*`（`TUI_KEYBINDINGS`）与 `app.*`（`APP_KEYBINDINGS`）两层，通过扁平的 `~/.pi/agent/keybindings.json` 自定义，并可在会话中运行 `/hotkeys` 查看当前生效键位。
- **四级分发决定谁抢先**：按键进入 `CustomEditor.handleInput()` 后依次经过 `onExtensionShortcut(data)` → 补全与上下文守卫（`Esc`、`Ctrl+D`、显式历史绑定等）→ `defaultEditor.onAction()`（`app.*`）→ `super.handleInput()`（`tui.*` 编辑器回落）。
- **扁平 Schema 与空数组禁用**：`keybindings.json` 必须是顶层扁平映射（不要再包一层 `"keybindings"`），设为 `[]` 即可禁用动作；运行 `/reload` 生效。
- **全屏滚动与退出边界**：`tuiMode` 默认为 `"fullscreen"`，全屏下 `tui.altScreen.*` 优先于同名编辑器键位，但裸 `Home`/`End` 仍留给编辑器行首/行尾（`Ctrl+Home`/`Ctrl+End` 滚 transcript）；退出与外部 `SIGTSTP` 均会同步恢复终端模式（硬杀除外）。

> 下面是完整的 `app.*`（43 项）与 `tui.*` 键位表、扁平配置示例、终端能力开关与源码锚点。

---

## 深水区：完整键位表、配置 Schema 与终端行为

## 一、TUI 和 SDK 的关系

```
┌─────────────────────────────────────────┐
│ TUI (packages/tui 自研差分渲染器)       │  ← 终端用户交互界面
│   interactive-mode.ts                   │
│   └─ 快捷键 → AgentSession 方法         │
├─────────────────────────────────────────┤
│ AgentSession (SDK)                      │  ← 会话生命周期、工具与扩展编排
│   prompt / steer / setModel / compact   │
├─────────────────────────────────────────┤
│ Agent (pi-agent-core) + Tools + pi-ai   │  ← 对话循环、工具执行与多 Provider API
└─────────────────────────────────────────┘
```

TUI 只是一个参考实现。**所有快捷键对应的能力，SDK 与 RPC 都有等价方法。**

---

## 二、应用层完整快捷键（`app.*`，43 项）

定义在 `packages/coding-agent/src/core/keybindings.ts` 的 `APP_KEYBINDINGS`，官方参考见 `packages/coding-agent/docs/keybindings.md`。其中 `Ctrl+S` 在 `/session`、`/model`、`/scoped-models`、`/thinking` 四个上下文里各自独立响应，互不冲突。

### 1. 核心应用操作（Application）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.interrupt` | `escape` | 取消 / 中断当前 agent run |
| `app.clear` | `ctrl+c` | 首次清空编辑器 / 再次退出（Clear editor first / exit second） |
| `app.exit` | `ctrl+d` | 编辑器为空时退出 pi |
| `app.suspend` | `ctrl+z`（原生 Windows 无默认 `[]`） | 挂起到后台（WSL 正常支持 `ctrl+z` 与 `fg`；外部 `SIGTSTP` 同样恢复终端并在 `fg` 后重绘） |
| `app.editor.external` | `ctrl+g` | 用外部编辑器打开当前输入（按 `externalEditor`、`$VISUAL`、`$EDITOR`、Windows Notepad、其余 `nano` 顺序解析） |
| `app.clipboard.pasteImage` | `ctrl+v`（Windows/WSL：`alt+v`, `ctrl+v`） | 从剪贴板粘贴内容（macOS 支持文件，跨平台支持图片或文本） |

### 2. 模型与思考（Models & Thinking）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.model.select` | `ctrl+l` | 打开模型选择器 |
| `app.model.cycleForward` | `ctrl+p` | 轮换到下一个模型（活动模型在单模型 scope 外时切入该唯一模型） |
| `app.model.cycleBackward` | `shift+ctrl+p`（Windows/WSL：`alt+p`） | 轮换到上一个模型 |
| `app.models.save` | `ctrl+s` | 在 `/model` 中设为全局默认模型，或在 `/scoped-models` 中保存作用域配置到 settings |
| `app.thinking.cycle` | `shift+tab` | 轮换 thinking level（`off` → `minimal` → `low` → `medium` → `high` → `xhigh` → `max`） |
| `app.thinking.save` | `ctrl+s` | 在 `/thinking` 选择器中把当前档位存为全局默认 |
| `app.thinking.toggle` | `ctrl+t` | 折叠/展开 thinking 块 |

### 3. 显示与消息队列（Display & Message Queue）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.tools.expand` | `ctrl+o` | 折叠/展开工具输出（含运行中 `!`/`!!` 命令输出；新输出继承当前展开状态并在 compaction/reload/resume/tree 后保持） |
| `app.message.copy` | `ctrl+x` | `/tree` 中复制选中消息；全屏模式且 `fullscreenCopyOnSelect: false` 时优先复制活动选区；否则复制最后一条 assistant 消息；OAuth 登录屏复制登录 URL |
| `app.message.followUp` | `alt+enter`（Windows/WSL：`ctrl+q`） | 将输入排入 follow-up 队列 |
| `app.message.dequeue` | `alt+up`（Windows/WSL：`alt+q`） | 将队列中的消息取回编辑器 |

### 4. Session 管理（Sessions）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.session.new` | 无默认（`[]`） | 新建会话（`/new`） |
| `app.session.tree` | 无默认（`[]`） | 打开会话树导航器（`/tree`） |
| `app.session.fork` | 无默认（`[]`） | 分叉当前会话（`/fork`） |
| `app.session.resume` | 无默认（`[]`） | 打开会话恢复选择器（`/resume`） |
| `app.session.togglePath` | `ctrl+p` | 在会话列表中切换路径显示 |
| `app.session.toggleSort` | `ctrl+s` | 在会话列表中切换排序方式 |
| `app.session.toggleNamedFilter` | `ctrl+n` | 切换仅显示已命名会话过滤器 |
| `app.session.rename` | `ctrl+r` | 重命名会话 |
| `app.session.delete` | `ctrl+d` | 删除会话 |
| `app.session.deleteNoninvasive` | `ctrl+backspace` | 搜索框为空时删除会话 |

### 5. Session 树导航与过滤（Tree Navigation，`/tree` 内）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.tree.foldOrUp` | `alt+left`, `ctrl+left`（macOS 优先显示 `alt+left`，其余平台优先 `ctrl+left`） | 折叠当前分支段，或跳到上一段起点 |
| `app.tree.unfoldOrDown` | `alt+right`, `ctrl+right`（同上） | 展开当前分支段，或跳到下一段起点/分支末端 |
| `app.tree.editLabel` | `shift+l` | 编辑选中树节点的标签 |
| `app.tree.toggleLabelTimestamp` | `shift+t` | 切换树标签时间戳显示 |
| `app.tree.filter.default` | `ctrl+d` | 树过滤：默认视图 |
| `app.tree.filter.noTools` | `ctrl+t` | 树过滤：隐藏工具结果 |
| `app.tree.filter.userOnly` | `ctrl+u` | 树过滤：仅用户消息 |
| `app.tree.filter.labeledOnly` | `ctrl+l` | 树过滤：仅带标签节点 |
| `app.tree.filter.all` | `ctrl+a` | 树过滤：显示全部节点 |
| `app.tree.filter.cycleForward` | `ctrl+o` | 向前轮换树过滤器 |
| `app.tree.filter.cycleBackward` | `shift+ctrl+o` | 向后轮换树过滤器 |

`/tree` 同时消费通用列表与编辑键位：`↑`/`↓`（`tui.select.up`/`down`）上下移动，`←`/`→`（`tui.editor.cursorLeft`/`Right`）或 `PageUp`/`PageDown` 翻页，`Enter` 跳转到选中节点，`Ctrl+X`（`app.message.copy`）复制选中节点，直接键入可见字符实时搜索过滤，`Escape`/`Ctrl+C` 清空搜索或关闭选择器。

### 6. Scoped Models 选择器（`/scoped-models` 内）

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `app.models.enableAll` | `ctrl+a` | 启用全部（或当前搜索匹配的）模型 |
| `app.models.clearAll` | `ctrl+x` | 清除全部（或当前搜索匹配的）模型 |
| `app.models.toggleProvider` | `ctrl+p` | 切换当前 provider 下所有模型 |
| `app.models.reorderUp` | `alt+up` | 上移模型在轮换列表中的顺序 |
| `app.models.reorderDown` | `alt+down` | 下移模型在轮换列表中的顺序 |

选择器内另用 `Space` 切换单条勾选（仅会话生效），`Ctrl+S`（`app.models.save`）持久化到 `settings.json`。

---

## 三、底层终端 UI 快捷键（`tui.*`）

`packages/tui/src/keybindings.ts` 定义 `TUI_KEYBINDINGS`，`coding-agent` 通过 `KEYBINDINGS = { ...TUI_KEYBINDINGS, ... }` 合并并覆盖少数平台差异（`tui.editor.undo`、`tui.altScreen.previousPrompt`/`nextPrompt`/`search`）。

### 编辑器光标与编辑

| 类别 | 常用键位 ID 与默认键 |
|---|---|
| 光标与历史 | `tui.editor.cursorUp/Down`（`up`/`down`）、`tui.editor.historyPrevious/Next`（默认空，绑定后无视光标位置直翻历史）、`cursorLeft/Right`（`left`/`ctrl+b`、`right`/`ctrl+f`）、`cursorWordLeft/Right`（`alt+left`/`ctrl+left`/`alt+b`、`alt+right`/`ctrl+right`/`alt+f`）、`cursorLineStart/End`（`home`/`ctrl+a`、`end`/`ctrl+e`）、`jumpForward/Backward`（`ctrl+]`、`ctrl+alt+]`）、`pageUp/Down`（`pageUp`/`ctrl+pageUp`、`pageDown`/`ctrl+pageDown`） |
| 文本编辑 | `deleteCharBackward`（`backspace`/`shift+backspace`）、`deleteCharForward`（`delete`/`shift+delete`/`ctrl+d`）、`deleteWordBackward`（`ctrl+w`/`alt+backspace`）、`deleteWordForward`（`alt+d`/`alt+delete`）、`deleteToLineStart/End`（`ctrl+u`/`ctrl+k`）、`yank`/`yankPop`（`ctrl+y`/`alt+y`）、`undo`（`ctrl+-`；原生 Windows `ctrl+z`；WSL `alt+z`） |
| 输入与选择 | `tui.input.newLine`（`shift+enter`/`ctrl+j`）、`submit`（`enter`）、`tab`（`tab`）、`copy`（`ctrl+c`）；`tui.select.up/down/pageUp/pageDown/confirm/cancel`（`up`/`down`/`pageUp`/`pageDown`/`enter`/`escape`+`ctrl+c`） |

### Fullscreen 模式与 Transcript 导航（`tui.altScreen.*`）

`tuiMode` 默认为 `"fullscreen"`（逃生舱：setting `tuiMode: "regular"` 或 CLI `--tui-mode regular`）。全屏下 `tui.altScreen.*` 控制主对话区滚动，并优先于同名编辑器键位（弹窗或补全列表聚焦时，翻页与跳转优先归当前列表）：

| Keybinding ID | 默认键位 | 说明 |
|---|---|---|
| `tui.altScreen.pageUp` / `pageDown` | `pageUp` / `pageDown` | 对话区向上/向下翻页 |
| `tui.altScreen.halfPageUp` / `halfPageDown` | 无默认（`[]`） | 半页滚动 |
| `tui.altScreen.lineUp` / `lineDown` | 无默认（`[]`） | 单行滚动 |
| `tui.altScreen.previousPrompt` / `nextPrompt` | `ctrl+shift+up`/`ctrl+up`、`ctrl+shift+down`/`ctrl+down`（Windows/WSL 仅 `ctrl+up`/`down`） | 跳到上一条/下一条标记消息 |
| `tui.altScreen.search` | `ctrl+shift+f`（Windows/WSL：`ctrl+f`） | 搜索已渲染对话区 |
| `tui.altScreen.searchNext` / `searchPrevious` | `enter`/`ctrl+g`、`shift+enter`/`ctrl+shift+g` | 下一条/上一条搜索命中 |
| `tui.altScreen.searchClose` | `escape` | 关闭对话区搜索 |
| `tui.altScreen.top` / `bottom` | `ctrl+home` / `ctrl+end` | 滚到对话区顶部 / 滚到底部并跟随新输出（裸 `home`/`end` 留给编辑器行首/行尾） |

---

## 四、自定义快捷键（`keybindings.json` 扁平 Schema）

创建或编辑 `<agent-dir>/keybindings.json`（默认 `~/.pi/agent/keybindings.json`）。**配置文件是顶层扁平映射**——直接以动作 ID 为键，值为单个键位字符串或键位数组；设为 `[]` 可禁用该动作。编辑后在会话内运行 `/reload` 生效（`KeybindingsManager.reload()`）。

```json
{
  "$schema": "https://pi.dev/schemas/keybindings.schema.json",
  "app.model.cycleForward": "ctrl+shift+right",
  "app.session.new": "ctrl+shift+n",
  "app.session.tree": ["ctrl+shift+t", "alt+shift+t"],
  "tui.altScreen.pageUp": []
}
```

- **校验与迁移**：`packages/coding-agent/src/core/keybindings.ts` 的 `toKeybindingsConfig()` 跳过 `$schema` 并校验每个值符合 `KeyId | KeyId[]`（不要再包一层 `"keybindings": { ...: { "keys": ... } }`，嵌套结构不会被识别）。历史无命名空间键名（如 `cycleModelForward`、`interrupt`）由 `migrateKeybindingsConfig()` 自动迁移到 `app.*`/`tui.*`。
- **按键语法**：`modifier+key`，修饰键为 `ctrl`、`shift`、`alt`、`super`（`super` 需终端支持 Kitty keyboard protocol），键名支持 `a-z`、`0-9`、`f1`-`f12`、特殊键（`escape`/`esc`/`enter`/`return`/`tab`/`space`/`backspace`/`delete`/`insert`/`clear`/`home`/`end`/`pageUp`/`pageDown`/`up`/`down`/`left`/`right`）及可见符号键。
- **Shifted 符号逻辑匹配**（`packages/tui/src/keys.ts`）：在 Kitty keyboard protocol（alternate keys）与 xterm `modifyOtherKeys` 下，`matchesKey()` 与 `parseKey()` 同时支持物理写法（如 `shift+=`）和产出符号逻辑写法（如 `+`、`ctrl++`），由 `getLogicalShiftedSymbolCandidate()` 消费隐式 Shift 并保留 Ctrl/Alt/Super（Kitty 覆盖 `SYMBOL_KEYS` 宽集合，xterm `modifyOtherKeys` 覆盖 `SHIFTED_SYMBOL_KEYS` 窄集合）。

---

## 五、终端能力、显示行为与架构要点

- **全屏选区与滚轮**：`fullscreenCopyOnSelect` 默认 `true`（拖选松手即经 OSC 52 复制）；设为 `false` 时用 `Ctrl+X` 优先复制选区。`fullscreenWheelScrollLines` 默认 `"auto"`（1–100，仅全屏有效，darwin 本地终端不二次加速）。
- **远程剪贴板与程序状态**：
  - `PI_CLIPBOARD_OSC52=1`：在本地剪贴板写入之后额外发送一次 OSC 52，适用于无 SSH 环境变量的远端 multiplexer/IDE daemon。
  - `PI_PROGRAM_STATUS`：通过 OSC 7501 上报 working / blocked（含启动前项目信任等权限弹窗）/ done / failed，默认先探测终端支持（`=1` 强制，`=0` 关闭；不含 prompt 或输出，tmux/screen 默认不转发）。底层 `Terminal` 接口要求实现 `setProgramStatus()`。
- **终端能力与主题**：settings `terminal.hyperlinks` / `images` / `trueColor` 与 `PI_HYPERLINKS` / `PI_TRUE_COLOR` / `PI_IMAGE_PROTOCOL` 覆盖自动探测（优先级：settings > env > 自动检测）；无 `theme` 设置时默认 `system`（经 OSC 10/11/4 推导）；内置识别 `TERM_PROGRAM=rex`（Kitty 图形 + trueColor + hyperlinks）。
- **`showHardwareCursor`**：默认 `false`（优先级 `settings.showHardwareCursor ?? (process.env.PI_HARDWARE_CURSOR === "1")`）。开启后仅显示终端真实光标、不再叠画反色假光标，并始终将光标定位至编辑插入点以支持 IME；可在 `/settings` 中即时切换。
- **进程退出与挂起恢复**：`packages/tui/src/tui.ts` 通过 `process.on("exit")` 同步恢复终端模式（关闭 mouse tracking / focus reporting / Kitty keyboard / alternate screen，硬杀除外）；`TUI.setSuspendSignalHandler()` 在收到外部 `SIGTSTP` 时执行与 `Ctrl+Z` 等价的恢复与重绘。
- **启动入口与运行模式**：`packages/coding-agent/package.json` 的 CLI 入口为 `"bin": { "pi": "dist/bundle/cli.js" }`（源码未打包构建另生成 `dist/cli.js`）。不传 `--mode` 默认进入交互式 TUI；`--mode` 仅接受 `"text" | "json" | "rpc"`（没有 `--mode interactive`）。TUI 在进程内直接持有 `AgentSession`，无内置 HTTP server。

---

## 引用

- 源码：`packages/coding-agent/src/core/keybindings.ts` — `APP_KEYBINDINGS`、`KEYBINDINGS`、`KeybindingsManager`、`toKeybindingsConfig()`、`migrateKeybindingsConfig()`
- 源码：`packages/tui/src/keybindings.ts` — `TUI_KEYBINDINGS`、`KeybindingsManager`
- 源码：`packages/tui/src/keys.ts` — `SYMBOL_KEYS`、`SHIFTED_SYMBOL_KEYS`、`getLogicalShiftedSymbolCandidate()`
- 源码：`packages/coding-agent/src/modes/interactive/interactive-mode.ts` 与 `components/`（`tree-selector.ts`、`model-selector.ts`、`scoped-models-selector.ts`、`thinking-selector.ts`）
- 源码：`packages/coding-agent/package.json`、`packages/coding-agent/src/cli/args.ts`、`packages/tui/package.json`
- 官方文档：`packages/coding-agent/docs/keybindings.md`、`packages/coding-agent/docs/settings.md`、`packages/coding-agent/docs/environment-variables.md`
- `_digested/`：[agent/04-Harness/README.md](../../_digested/agent/04-Harness/README.md) — Agent 内部接线层（Extensions、Skills、Tools、System Prompt）
- `_digested/`：[integration/02-advanced.md](../../_digested/integration/02-advanced.md) — TUI 与 SDK 架构关系

---

## 版本史

- **v0.84.4–v0.85.1**：引入 `fullscreenCopyOnSelect`、`terminal.*` 能力覆盖，并修复 `/model` 与 `/thinking` 中 `Ctrl+S` 保存键的可配置性。
- **v1.0.0–v1.0.3**：`fullscreen` 成为默认 TUI 模式；`tui.altScreen.top`/`bottom` 重排为 `ctrl+home`/`ctrl+end`（释放裸 `home`/`end` 给编辑器）；OAuth 登录屏接入 `Ctrl+X` 复制；默认主题改为 `system`。
- **v1.2.0–v1.4.0**：新增 shifted 符号逻辑匹配、`PI_CLIPBOARD_OSC52`、OSC 7501 `PI_PROGRAM_STATUS`（`Terminal.setProgramStatus`）、`showHardwareCursor` 改为仅显真实光标、`process.on("exit")` 终端恢复与 `marked-cjk-friendly`。
- **v1.5.0–v1.7.0**：Windows/WSL 增配 `alt+v`+`ctrl+v` 粘贴与 `alt+p` 反向切模型；支持外部 `SIGTSTP` 挂起恢复；默认表常量统一命名为 `TUI_KEYBINDINGS` / `APP_KEYBINDINGS`；CLI 打包入口收敛至 `dist/bundle/cli.js`。

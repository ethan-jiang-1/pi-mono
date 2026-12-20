# 04 — TUI 无头测试与 Node:test 实践：VirtualTerminal 与字符网格断言

> **源码锚点**：
> - 测试入口与运行器：`packages/tui/package.json`（`"test": "node --test --test-reporter=dot --test-reporter-destination=stdout test/*.test.ts"`，50 份测试文件）
> - 虚拟终端核心实现：`packages/tui/test/virtual-terminal.ts`（219 行）
> - 复杂交互用例：`packages/tui/test/editor.test.ts`、`packages/tui/test/tui-alt-screen.test.ts`

---

## 一、核心痛点：为什么 TUI 测试容易脆弱？

终端交互应用（TUI）的自动化测试向来以“难写、易挂、脆弱”著称：
1. **ANSI 逃逸码污染**：终端中渲染一段红色文本，底层输出的是 `\x1b[31mHello\x1b[0m`。若直接做字符串对比，任何颜色样式或光标移动的微小重构都会让断言大面积失效；
2. **光标位置与屏幕重绘时序**：终端渲染依赖光标跳跃（`\x1b[10;20H`）和差异更新（Differential Rendering）。如果测试环境没有屏幕缓冲，无法断言某个组件最终显示在第几行第几列；
3. **CJK 宽字符与多字节组合码切分**：中文、日文字符占两个终端列宽，Emoji 含组合序列，行尾截断极易出现边框错位；
4. **TTY 原始模式污染**：测试中若强行调用 `process.stdin.setRawMode(true)`，进程异常退出时会锁死宿主终端。

---

## 二、架构决策：为什么 `packages/tui` 弃用 Vitest、独占 `node:test`？

在 `pi-mono` 的 12 个子包中，其余 11 个包均使用 Vitest，唯独 `packages/tui` 严格使用 Node.js 内置的 `node:test` 与 `node:assert`：

```bash
# 规范命令（在 packages/tui 目录下）:
node --test test/specific.test.ts
```

### 底层原因
- **避免 Vitest Worker 沙箱干扰原生流**：Vitest 在 Worker 线程与转换器中拦截并包装了 `process.stdout` 与事件循环。涉及 TTY 探测、窗口尺寸变更（`SIGWINCH`）与原始字节序列时，中间虚拟层容易引起流事件截断或时序偏差；
- **零外部运行器开销与进程纯净**：`node:test` 不注入全局变量，直接贴近真实 Node.js I/O 管道；单组件用例毫秒级跑完，全包 50 份测试可在数秒内收敛。

---

## 三、解密 VirtualTerminal：基于 `@xterm/headless` 的无头终端

为了在无物理显示器的 CI 环境下准确验证终端渲染，`packages/tui` 基于 `@xterm/headless` 构建了 `VirtualTerminal`（`packages/tui/test/virtual-terminal.ts`，219 行）：

![VirtualTerminal 无头终端字符栅格测试架构](figures/04-virtual-terminal-grid.svg)

```
[TUI 组件: Editor / SelectList / Overlay]
       │
       ▼ 输出原生 ANSI 转义序列 (\x1b[?2004h, \x1b[2J, ...)
[VirtualTerminal (80x24 虚拟网格)]
       │
       ├─► 1. xterm 内存解析引擎: 将 ANSI 序列映射到二维字符矩阵
       │
       ├─► 2. 模拟输入 (sendInput): 向组件注入键盘击键与括号粘贴流
       │
       ├─► 3. 模拟重绘与缩放 (resize): 动态调整 columns/rows 并触发 onResize
       │
       ▼
[node:assert 语义断言: getViewport() / getCursorPosition()]
       └─► 提取纯净字符文本断言最终视口状态（彻底剥离 ANSI 杂质）
```

### 1. 纯净字符矩阵提取（`getViewport` 与 `flushAndGetViewport`）

`VirtualTerminal` 维护由 xterm 引擎驱动的二维字符缓冲。测试无需关心中间发出了多少次光标跳跃，只需断言**视口第 N 行的最终显示文本**：

```typescript
// 选自 packages/tui/test/virtual-terminal.ts
getViewport(): string[] {
  const lines: string[] = [];
  const buffer = this.xterm.buffer.active;

  // Get only the visible lines (viewport)
  for (let i = 0; i < this.xterm.rows; i++) {
    const line = buffer.getLine(buffer.viewportY + i);
    if (line) {
      lines.push(line.translateToString(true));
    } else {
      lines.push("");
    }
  }

  return lines;
}
```

通过 `line.translateToString(true)` 洗脱所有样式与光标逃逸码，保留与人眼所见一致的纯净文本行。

### 2. 交互仿真与击键注入

测试向虚拟终端注入原始按键与控制序列，并用 `node:assert` 验证最终状态：

```typescript
terminal.sendInput("hello world\r"); // 模拟敲入文本并按回车
terminal.sendInput("\x1b[A");        // 模拟按下上方向键 (Up Arrow)
```

---

## 四、硬核回归测试矩阵

`packages/tui/test/` 沉淀了针对终端极端边界场景的回归用例：

1. **CJK 与表情符号边界回归（`packages/tui/test/regression-overlay-cjk-boundary.test.ts`）**：
   测试对话历史包含中文与中英混排时，浮动 Overlay 遮罩层的行宽计算与边框对齐；
2. **Alt-Screen 全屏缓冲切换（`packages/tui/test/tui-alt-screen.test.ts`）**：
   Pi 默认开启 fullscreen 模式。测试断言进入交互时发送 `\x1b[?1049h` 切换备用屏幕缓冲并在退出时恢复主屏幕；`packages/tui/src/tui.ts` 通过 `process.on("exit")` 兜底处理未调用 `stop()` 的直接 `process.exit()` 路径（硬杀 `SIGKILL` 与原生崩溃仍不覆盖）；
3. **大数据量流式吞吐压力测试（`packages/tui/test/alt-screen-large-transcript-bench.ts`）**：
   验证上万行流式输出下虚拟视口滚动计算的 CPU 与内存稳定性；
4. **进程直接退出兜底（`packages/tui/test/exit-restore.test.ts` + `packages/tui/test/fixtures/exit-without-stop.ts`）**：
   子进程不调 `stop()` 直接退出，断言 stdout 仍输出 bracketed paste 关闭、Kitty keyboard pop 与 SGR reset 恢复序列；
5. **Markdown 渲染边界（`packages/tui/test/markdown.test.ts`）**：
   验证未闭合 `$$` 不吞没 GFM 表格，以及通过 `marked-cjk-friendly` 正确处理 CJK 标点旁的粗/斜体；
6. **补全查询转义（`packages/tui/test/autocomplete.test.ts`）**：
   验证包含 `[` / `(` 等正则元字符的文件补全查询能正确转义给 `fd` 而非返回空；
7. **终端图像协议探测（`packages/tui/test/terminal-image.test.ts`）**：
   验证各终端（含 `TERM_PROGRAM=rex`）对 Kitty images、truecolor 与 OSC 8 的能力判定；
8. **多终端按键路由矩阵（`packages/tui/test/tui-alt-screen.test.ts`，回归修复 `#10314`）**：
   向虚拟终端批量注入不同终端的 Home/End 逃逸序列（`\x1bOH`、`\x1b[F`、`\x1b[57423u` 等），断言全部路由给聚焦编辑器；再注入 `\x1b[1;5H` / `\x1b[1;5F`（Ctrl+Home/End），断言路由给 transcript 顶/底滚动。这是“终态断言”在输入侧的镜像：将多终端兼容问题收束为可穷举的序列表。

---

## 五、对 Agent 与扩展开发者的启示

1. **测试视图的最终栅格状态，而非中间转义序列**：
   通过无头终端还原二维字符网格后断言行文本与光标坐标，使 UI 测试具备抗重构韧性；
2. **按协议特性选测试运行器**：
   当代码直面 TTY、信号或子进程 I/O 时，优先选择原生 `node:test` + `node:assert`，避免被重型框架的虚拟层反噬。

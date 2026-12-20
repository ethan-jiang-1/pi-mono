# 4. 项目层：`.pi/` 目录的组织

项目 `.pi/` 目录同时承载 `prompts/`、`skills/` 和 `extensions/`，新手最常把流程全写成重扩展，或把需要钩子拦截的逻辑硬塞进 Markdown 模板。判断放哪个子目录，本质上只看一个两难：**这条能力是否需要运行期代码介入**。

- **纯文本初始指令 → `prompts/`**：无控制流、无状态，执行 `/<命令>` 时才展开为输入文本。
- **按需领域清单与配套脚本 → `skills/`**：启动时只挂目录摘要进 `<available_skills>`，正文按需 `read` 或 `/skill:<name>` 加载。
- **事件钩子、UI、工具拦截或会话状态 → `extensions/`**：需过 project trust，用 TypeScript 工厂函数接入 `ExtensionAPI`（多数 50–200 行）。

## 用户问题

项目 `.pi/` 目录可以放 prompts、extensions、skills。但它们之间的分工是什么？什么场景只用 prompt 就够了、什么场景需要 extension？什么时候该把东西从 `.pi/` 移到全局层、什么时候该提成包？

以一个已有实践为例：pi-mono 自己的 `.pi/`。

```text
.pi/
├── prompts/              # 7 个 prompt template（cl/deslop/dup/is/pr/sa/wr）
├── extensions/           # 4 个 TypeScript 扩展
│   ├── tps.ts            # token 速率监控
│   ├── redraws.ts        # TUI 重绘统计
│   ├── import-repro.ts   # CI 会话导入
│   └── prompt-url-widget.ts # GitHub URL 自动 widget
├── skills/               # 5 个 skill（add-llm-provider/github-work/interactive-testing/p2-ui/release）
├── git/.gitignore        # 托管 git 包目录占位
└── npm/.gitignore        # 托管 npm 包目录占位
```

此外，任意受信任项目的 `.pi/` 还可以放置 `settings.json`（项目设置与 `packages`）、`mcp.json`（项目 MCP 服务器）、`themes/`（项目主题）以及 `SYSTEM.md` / `APPEND_SYSTEM.md`（替换或追加项目系统提示）。

为什么是这些、不是别的？

## 三个子目录的分工

| 子目录 | 注入方式 | 生命周期 | 用途 |
|---|---|---|---|
| `prompts/` | 用户执行 `/<命令>` 时展开为输入文本（启动时不注入正文） | 每次 `/<命令>` 调用 | “给 agent 说的话”——固定流程的初始指令 |
| `extensions/` | jiti 加载期注入，挂到 agent loop（需 project trust） | 整个 session | “运行时能力注入”——需要事件钩子、UI 操作、工具拦截的场景 |
| `skills/` | 启动时仅把 `name`/`description`/路径加入 `<available_skills>` 目录，正文按需 read 或 `/skill:name` 加载 | 按需 | “多步骤 checklist 与领域规范”——跨子系统的结构化过程 |

**选择判据：只看一个维度——需不需要运行时钩子**

```
一个能力需要注入到 pi
    │
    ├─ 只需要一段文本指令？──→ prompt template（~20 行 .md）
    │   
    └─ 需要运行时行为？
        ├─ 需要挂事件（before_agent_start / tool_call / agent_end）？──→ extension（TS）
        ├─ 需要操作 UI？──→ extension（TS）
        ├─ 需要拦截/替换工具？──→ extension（TS）
        └─ 只是结构化清单、agent 按自己节奏读？──→ skill（.md）
```

## 子目录内文件设计的通用原则

### prompt template

- 推荐填写 `description`（显示在 `/` 补全列表中；省略时 Pi 回退使用正文首行非空文本）
- 如果接受参数，可加 `argument-hint`（如 `<url>` 或 `[focus]`）
- 参数支持 `$1`、`$2`、`$ARGUMENTS`、`\$@`（全部参数空格拼接）、`${1:-default}`、`${@:N}`、`${@:N:L}`
- 如果实现的行为是一次性的（“审查这个 PR”），三五十行够了。
- 如果实现了复杂的流程控制（多步状态机、条件拦截、UI 交互），**说明你应该用 extension**。prompt 不是编程语言。

**红线**：prompt 里不能有 `if/else` 逻辑、不能有循环、不能有状态。这些是 extension 的事。

### extension

- 一个 TS 文件，默认导出一个工厂函数 `export default function (pi: ExtensionAPI)`
- 可以同时做多件事（注册命令、挂钩子、改 UI）——七条轴任意组合
- 推荐命名体现功能（`prompt-url-widget.ts` 比 `gh-integration.ts` 好）
- 如果扩展依赖外部 CLI（如 `gh`），在文件顶部的注释里写清楚

**长度基准**：多数 50-200 行。如果超过 500 行，考虑拆成多个文件或逻辑外包给一个 npm 包。

### skill

- 带 frontmatter 的 Markdown 文件（`name`、`description`）
- 正文是多步骤的结构化流程
- 与 prompt 的区别：skill 是 agent 主动调用（按需 read），prompt 是被动注入
- 与 extension 的区别：skill 没有运行时能力，不能挂钩子

**适用场景**：
- 跨子系统的 checklist（"加一个 LLM provider 要改 7 个文件"）
- 固定验证流程（"跑完检查后按这些规则判断是否通过"）
- 你希望在多个 harness 之间共享的知识（skill 是 Agent Skills 标准，CC/Codex 也读）

## 为什么 pi-mono 的 `.pi/` 长这样

### 7 个 prompt 覆盖固定文本工作流

| 命令 | 覆盖的工作流 | 为什么是 prompt 不是 extension |
|---|---|---|
| `/cl` | 发布前的 changelog 审计 | 只需要一段详细的初始指令 + 步骤列表，无运行时行为 |
| `/deslop` | 代码清理与去冗余 | 固定审查指令，无需运行时钩子 |
| `/dup` | 重复 issue 检索与归并 | 固定流程文本即可驱动 |
| `/is` | issue 分析 | 同上——文本指令就够了 |
| `/pr` | PR 审查 | 同上（审查前的 URL 元数据卡片抽离到 `prompt-url-widget.ts`） |
| `/sa` | 安全 advisory 发布 | 约束密度高，但仍然只是文本指令 |
| `/wr` | 端到端收尾 | 同上 |

**关键观察**：7 个 prompt 全部只做一件事——“给 agent 一段固定的初始指令”，**没有运行时钩子**。所有需要运行时能力的行为（URL 抓取、token 统计、会话导入）都被抽到了 extension 里。

### 4 个 extension 各自需要运行时能力

| 扩展 | 需要的轴 | 为什么不能是 prompt |
|---|---|---|
| `tps.ts` | 轴 2（`agent_end` 等事件） | 需要等 agent 跑完才能统计，prompt 做不到 |
| `redraws.ts` | 轴 1（命令）+ 轴 5（TUI 操作） | 需要读 TUI 内部计数器 |
| `import-repro.ts` | 轴 1（`/ir` 命令）+ 轴 5（UI）+ 轴 6（写 session 并切换） | 需要网络请求 + 文件 IO + session 切换 |
| `prompt-url-widget.ts` | 轴 2（`before_agent_start`/`session_start` 事件）+ 轴 5（widget） | 需要异步抓取 + TUI widget |

### 5 个 skill 承载按需多步骤规范

仓库 `.pi/skills/` 下包含 `add-llm-provider.md`、`github-work.md`、`interactive-testing.md`、`p2-ui.md`、`release.md`——均为跨子系统或多步骤操作清单。这类长流程放进 `AGENTS.md` 会常驻消耗上下文，放进 extension 又没有必要（无需运行时钩子），skill 是最合适的形态。

### 2 个托管目录占位

`git/` 和 `npm/` 放了 `.gitignore`，供项目本地托管包（`pi install -l`）落地而不被提交进主仓库。

## 从实例到原则

pi-mono 的 `.pi/` 验证了三条原则：

1. **prompts 只放“agent 收到一段指令就够”的工作流。** 7 个 prompt = 7 段固定指令，无控制流。
2. **extensions 放一切需要运行时行为的东西。** 4 个 extension = 4 个不同的运行时需求。
3. **skills 放按需加载的多步骤规范与 checklist。** 5 个 skill 只在匹配任务或 `/skill:<name>` 时才读入正文。

如果拆开原则再合成判断方法：

> 如果你写 prompt 的时候在想“不行，这需要拦截工具”或“不行，agent 做完后要在 TUI 做第二件事”——你该写的是 extension。如果只是“每次干这件事时告诉 agent 同样的步骤”——prompt 就够了。

## 锚点

- 本仓库项目 `.pi/` 目录（`.pi/prompts/`、`.pi/extensions/`、`.pi/skills/`）
- `packages/coding-agent/docs/prompt-templates.md`、`docs/extensions.md`、`docs/skills.md`、`docs/configuration.md`
- 扩展系统机制：`agent/01-Anatomy/1.4_Extension_System.md`

## 最小例证

**例证 1（prompt vs extension 分界线）**：对比 `.pi/prompts/pr.md`（纯文本审查模板）和 `packages/coding-agent/examples/extensions/plan-mode/index.ts`（带运行时工具切换、快捷键、事件拦截与 widget 的完整扩展）。选择哪个的依据是“需不需要运行时行为”。

**例证 2（核心工具与扩展面比例）**：`packages/coding-agent/src/core/tools/index.ts` 只定义了 8 个内置工具（`ToolName`），而 `packages/coding-agent/examples/extensions/` 承载了数十种工作流与集成能力——能力不在核里，在扩展面里。`.pi/` 就是项目级扩展面。
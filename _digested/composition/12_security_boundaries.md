# 12. 安全边界与隔离策略

Pi 默认按当前 OS 用户权限运行，没有逐次审批弹窗，普通扩展也在同一进程内执行。很多人因此试图靠多写几条 `tool_call` 拦截或把项目标成未信任来“锁死风险”——但这混淆了两件完全不同的事：**防 honest mistake 的控制面护栏**，与**防越权和 prompt injection 的操作系统硬边界**。一旦放开 `bash`，只有容器、受管沙箱或 VM 才能真正拦住宿主文件、内网与凭据泄露。

![Pi 安全边界与四档隔离策略](figures/security-boundaries-map.svg)

### 先记住四个核心判断

- **分清三个内部组件各自挡什么**：`project trust` 只拦 `.pi/` 受保护资产，不拦 `AGENTS.md` 注入；普通扩展（轴 1–7）与 Pi 同进程无隔离；QuickJS `codemode` 只隔离脚本求值（256 MB），工具调用仍以宿主权限执行。
- **Chord v2 多宿主仍受宿主环境兜底**：`apps/roam` 把会话 worker 和 TUI 放到独立/受控子进程并加了 principal/ticks 准入，但 shell 工具最终能碰什么仍取决于运行环境。
- **白名单与 `--no-mcp` 是收窄面，不是沙箱**：`--no-mcp` 可直接压掉 `builtin:mcp`；`output-files.ts` 统一用 `0o600` + `wx` 防符号链接抢占；`mcp.json` 的 `auth` 只允许写在全局层。
- **按阶段降权比常驻弹窗更靠谱**：探索和计划阶段用 `--tools read,grep,find,ls --no-mcp`（计划加 `write`），实现阶段再进入可信仓库或容器/VM 放开全工具。

## 深水区：四档隔离、方案对照与最小例证

## 用户问题

Pi 默认按当前操作系统用户权限运行——agent 不为每次工具调用弹窗审批，扩展与托管包也在同一进程内执行。这听上去很危险。“全权”到底意味着什么？不同隔离方案各自保住了什么，又漏掉了什么？

## 四档隔离与各运行时的沙箱定位

**核心判断**（来自 `harness/02-Boundaries/2.1_no_sandbox.md` 与 `packages/coding-agent/docs/security.md`）：

Pi coding-agent 不内置 OS 沙箱。内置控制面只有 **project trust**（控制是否加载项目 `.pi/` 配置、包与扩展）、**工具白名单 / `--no-mcp`**（收窄模型能调的接口）以及**临时输出文件权限加固**。真正的安全边界来自外部操作系统或虚拟化隔离（Docker / Docker Sandboxes / OpenShell / Gondolin micro-VM / bwrap / 专用 VM）。

**不同运行组件自带的局部边界必须分清**：

- **`coding-agent` 普通扩展（轴 1–7）**：与 Pi 同进程运行，**没有进程或文件系统隔离**；扩展代码可访问宿主全部用户权限与环境变量。
- **Codemode QuickJS 沙箱（`packages/codemode`）**：只隔离脚本求值本身（无 Node API / 文件系统 / 网络 / 定时器，256 MB 内存上限）；脚本调用的任何工具仍经由宿主 `ctx.executeTool()` 与 `tool_call` 管线以宿主权限执行。
- **Chord v2 多宿主边界（轴 8，见 [`10_extension_axes/10i_process_axis.md`](10_extension_axes/10i_process_axis.md)）**：在 `apps/roam` 中，每个会话拥有独立 worker 进程（`@earendil-works/chord/workers`），终端客户端运行在受控子进程沙箱（`@earendil-works/chord/tui` + `@earendil-works/chord/tui/launcher`），对象调用受 principal 与 ticks 准入控制。但执行 shell 工具的宿主机权限边界依然由运行环境决定。

从最松到最严的四档隔离：

| 档位 | 配置 / 手段 | 保护范围 | 配置成本 | 日常成本 |
|---|---|---|---|---|
| 0 | YOLO 默认 | 仅受当前 OS 账号权限约束 | 0 | 0 |
| 1 | 工具白名单 + `--no-mcp` + project trust | 收窄模型可调用工具与项目资源加载（安全网，非 OS 边界） | 极低（一行 CLI 或 `settings.json`） | 极低 |
| 2 | 工具级隔离（Gondolin micro-VM / bwrap）或整进程容器（Plain Docker / Docker Sandboxes / OpenShell） | 文件系统、进程与网络隔离（按方案不同保护凭据） | ~10 分钟配一次 | 容器 / VM 启动与挂载管理 |
| 3 | 专用 VM / 一次性环境 | 完全硬件/虚拟化隔离，exit 即销毁 | ~30 分钟配一次 | VM 编排 |

### 档位 0：YOLO 默认

代理可以：
- 读、写、删除、执行当前 OS 用户可访问的任何文件
- 运行任何命令（包括破坏性删除、推送代码、访问内网或生产 API）
- 读取当前环境可见的密钥和凭证

**适用前提**：本地无敏感生产凭证、非共享机器，或已配合版本控制/快照且可接受误操作恢复成本。

### 档位 1：工具白名单、`--no-mcp` 与输出文件权限边界

通过 `settings.json` 的 `defaultTools` 或启动参数收窄工具面：

```bash
pi --tools read,grep,find,ls         # 只读声明面（注意不隐式剔除 MCP，需配合 --no-mcp 或 --exclude-tools）
pi --tools read,grep,find,ls --no-mcp # 只读且不加载任何 MCP 服务器
pi --exclude-tools 'mcp__*'          # 剔除全部 MCP 工具
pi --no-tools                        # 纯对话，无工具
pi --no-approve                      # 非交互/一次性拒绝加载受保护项目资源
```

需要记住三条边界事实：

- **白名单管的是“能否调某工具”，不是命令语义沙箱**：一旦允许 `bash` 或 `powershell`，shell 可以读任意宿主可见文件；`tool_call` 拦截只能做防误操作护栏。
- **`--no-mcp` 是收窄外部工具面的直接开关**：直接不加载内置 `builtin:mcp` 扩展——不连任何 MCP server、无 MCP 工具、无 `/mcp` 命令，即使 settings 或 `-e` 显式启用也压掉。此外，`mcp.json` 中用于向远端发送 Pi provider 凭证的 `auth` 字段只允许写在用户级 `~/.pi/agent/mcp.json`，禁止项目 `.pi/mcp.json` 将存储凭证导向不可信 URL。
- **输出文件统一 `0o600` + `wx` 标志**：所有 Pi 写向系统临时目录、供模型读取的落盘输出（bash 截断输出、codemode spill、MCP 二进制资源、图片等）统一经 `packages/coding-agent/src/utils/output-files.ts`（`OUTPUT_FILE_MODE`、`writeOutputFile`）创建，权限 `0o600`（仅当前用户可读）且用 `wx` 防止跟随预置符号链接抢占。

### 档位 2：工具级隔离与整进程容器（见 `docs/containerization.md`）

官方文档按隔离覆盖面给出四类标准落地方案（另含社区 Linux bwrap 包装）：

| 方案 | Pi 跑在哪 | 被隔离的对象 | 凭据暴露面 |
|---|---|---|---|
| **Plain Docker** | 容器内 | Pi、内置工具、`!` 命令与全部扩展 | 传入容器的环境变量（不要挂载宿主 `~/.pi/agent`） |
| **Docker Sandboxes (`sbx`)** | 受管沙箱内 | Pi、内置工具、`!` 命令与全部扩展 | 真实 provider 凭据留在宿主机，由代理在出口替换占位符 |
| **NVIDIA OpenShell** | 本地或远端沙箱 | Pi、内置工具、`!` 命令与全部扩展 | 策略控制凭据与推理路由 |
| **Gondolin 扩展** | 宿主机 | 仅内置工具（`read`/`write`/`edit`/`bash`/`grep`/`find`/`ls`）与 `!` 命令 | 文件凭据留在宿主机，但 VM 内命令默认继承宿主环境变量，其他扩展工具仍在宿主机运行 |
| **bwrap 扩展（Linux 社区）** | 宿主机 | 仅包装后的 `bash` 子进程 | 仅限绑定挂载目录 |

示例（Plain Docker，不挂载宿主 `~/.pi/agent`）：

```bash
docker run --rm -it \
  -e ANTHROPIC_API_KEY \
  -v "$PWD:/workspace" \
  -v pi-agent-home:/root/.pi/agent \
  pi-sandbox
```

### 档位 3：专用 VM / 一次性环境

社区共识（`_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C5）：

> "Run this in a VM, container, or disposable environment."
> "Treat this like giving a very fast junior operator shell access."

典型做法：一次性 VM、干净 CI runner、或仅包含无敏感数据工作副本的隔离主机。

## 安全模型的核心哲学

Pi 的安全模型不是靠弹窗数量制造“安全感”，而是明确区分**防误操作护栏**与**真正的操作系统隔离边界**：

- `project trust` 阻止不受信任仓库静默加载 `.pi/extensions`、`.pi/settings.json`、`.pi/mcp.json` 等受保护资源，但它**不限制**已启用工具的 OS 权限，也不阻止仓库内 `AGENTS.md` / 代码注释中的 prompt injection。
- `tool_call` 权限扩展是防 honest mistake 的安全网，不是防对抗性越狱的牢笼。
- 真正要保护宿主机文件、密钥和内网服务，必须上容器、受管沙箱或 VM。

## 推荐的分阶段降权用法

```bash
# 探索阶段（只读且关闭 MCP）
pi --tools read,grep,find,ls --no-mcp "理解 auth 模块"

# 计划阶段（只读 + 写 PLAN.md）
pi --tools read,grep,find,ls,write --no-mcp "把方案写成 PLAN.md"

# 实现阶段（在可信仓库或容器内全工具）
pi "实现 PLAN.md"
```

## 锚点

- `packages/coding-agent/docs/security.md`：安全边界与 project trust 规则
- `packages/coding-agent/docs/containerization.md`：Plain Docker、Docker Sandboxes、OpenShell、Gondolin 完整配置指南
- `packages/coding-agent/src/utils/output-files.ts`：临时输出文件 `0o600` + `wx` 创建边界
- `harness/02-Boundaries/2.1_no_sandbox.md`：无内置沙箱的设计边界分析
- [`10_extension_axes/10i_process_axis.md`](10_extension_axes/10i_process_axis.md)：Chord v2 worker 与 TUI 沙箱进程边界
- `_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C5（社区安全共识）

## 最小例证

**例证 1（白名单 + `--no-mcp` 收窄能力面）**：启动 `pi --tools read,grep,find,ls --no-mcp`，要求修改文件时模型没有 `write`/`edit`/`bash` 或 MCP 写工具可用，只能停留在分析层。

**例证 2（容器只读挂载提供硬边界）**：`docker run --rm -v "$PWD:/workspace:ro" pi-sandbox -p "find /workspace -type f"` 下即使命令里执行 `rm`，也会被内核文件系统挂载属性直接拒绝——这才是操作系统级边界。

# 06 — 二进制本地 SSE 桩与 Tmux 受控交互测试：端到端冒烟工程学

单测和 Harness 全绿，独立打包产物（Standalone Binary 或桌面端 Bundle）仍可能在最后一步翻车：漏打 `.wasm` 或原生资产、`worker_threads` 路径解析失效、真实终端下按键或渲染崩溃。

- **本地 SSE 微桩闭环验证**：`smoke-test-codemode-binary.mjs` 起随机端口 HTTP 服务，用零外网两轮流式响应穿透“二进制加载 → Worker 调度 → QuickJS 求值 → 工具回传 → 退出”。
- **`tmux` 验收必须跑完回复**：在 `/tmp` 下分别实测 Node 与 Bun release 二进制，提交 prompt 并等模型完整渲染；仅“能启动不报错”不算通过。
- **桌面端同样脱离构建机验收**：`pi-roam-mac-release.yml` 解包 `Pi.app` / `Pi.dmg` 到全新 runner，依次跑签名/公证核验、启动冒烟与内容预算对比。

> **源码锚点**：
> - 独立二进制 SSE 冒烟测试：`scripts/smoke-test-codemode-binary.mjs`（178 行）
> - 终端交互式冒烟规程：`.pi/skills/interactive-testing.md`
> - 桌面端独立打包验证：`.github/workflows/pi-roam-mac-release.yml`（`smoke-app.sh` 与 Gatekeeper 验证）
> - 发布流程前置检查：`AGENTS.md`（"Testing pi Interactive Mode with tmux"）

---

## 一、发布期的“最后一公里”挑战

在现代 Agent 研发中，即便所有 TypeScript 单测和 Harness 集成测试全部通过，发布独立产物（Standalone Binary 或桌面应用 Bundle）时，仍然存在三大盲区：

1. **二进制打包漏包（Bundling Amnesia）**：打包工具可能遗漏非 JS 资产（如 QuickJS 的 `.wasm` 文件、原生 C++ 绑定 `.node` 或默认主题配置）；
2. **多进程与沙箱通信故障**：打包成单文件后，内部通过 `worker_threads` 启动子工作线程可能因路径解析差异失败；
3. **真实 TTY 交互崩溃**：在未接入真实终端驱动的情况下，无头单元测试无法验证独立二进制在真实终端下的按键响应与渲染收官。

Pi-mono 通过两套冒烟体系覆盖上述盲区：**本地微型 SSE HTTP 桩测试** 与 **基于 `tmux` 的受控终端屏显录制测试**。

---

## 二、解密 smoke-test-codemode-binary.mjs：本地微型 SSE 仿真服务器

`codemode` 在独立的 QuickJS-WASM 沙箱中执行模型编写的代码。为了验证编译后的独立可执行二进制文件是否完整携带了 Worker 与 WASM 资产，`scripts/smoke-test-codemode-binary.mjs`（178 行）构造了一个自包含的本地闭环：

```
[smoke-test 启动]
       │
       ├── 1. Node 本地起原生 HTTP 服务: listen(0, "127.0.0.1")（随机可用端口）
       ├── 2. mkdtemp 构造临时运行目录
       │
       ▼
[子进程: spawn(piBinary, ["--model", "custom:http://127.0.0.1:port", ...])]
       │
       ▼ 向本地 HTTP 发起 POST /chat/completions
[本地微型 SSE 服务]
       │
       ├─► Request 1: 吐出 Server-Sent Events (SSE) 流:
       │     data: { tool_calls: [{ name: "codemode", arguments: { code: 'text("PI_CODEMODE_WORKER_OK")' } }] }
       │     data: [DONE]
       ▼
[piBinary 执行 QuickJS Worker]
       │
       ▼ 将执行产物带回 Request 2: POST /chat/completions（携带 tool_result）
[本地微型 SSE 服务]
       │
       ├─► 检查 Payload 是否包含标记: "PI_CODEMODE_WORKER_OK"
       ├─► 若包含 ──► 返回最终 SSE: { content: "PI_CODEMODE_BINARY_SMOKE_OK" }
       └─► 若缺失 ──► 返回最终 SSE: { content: "PI_CODEMODE_BINARY_SMOKE_FAILED" }
       ▼
[smoke-test 断言]
       └─► 断言二进制退出码为 0，且终端输出包含 SUCCESS 标记
```

### 为什么这种设计极度优越？

1. **零外部网络开销**：测试打包二进制不需要连接真实的 OpenAI 或 Anthropic API，本地随机端口自建 HTTP 桩即可提供完全兼容的流式端点；
2. **协议级闭环断言**：一次运行完整穿透了“二进制加载 -> 配置解析 -> HTTP 客户端通信 -> 接收 SSE 流 -> 调度 Worker 线程 -> QuickJS 沙箱求值 -> 工具结果回传 -> 进程正常退出”的全链路。

---

## 三、解密 tmux 受控交互测试（Interactive Testing with tmux）

在发布正式 Release 版本前，Pi-mono 在 `.pi/skills/interactive-testing.md` 中规定了基于 `tmux` 的交互冒烟流程。

### 1. 受控无头终端编排

```bash
# 1. 创建固定尺寸 (80x24) 的隔离 tmux 会话（发布冒烟加 -c /tmp）
tmux new-session -d -s pi-test -x 80 -y 24

# 2. 注入启动命令（发布验收替换为 release 二进制绝对路径）
tmux send-keys -t pi-test "./pi-test.sh" Enter

# 3. 稍候启动并捕获第一屏字符
sleep 3 && tmux capture-pane -t pi-test -p

# 4. 模拟输入真实 prompt 并回车
tmux send-keys -t pi-test "your prompt here" Enter

# 5. 模拟特殊功能键（如 Escape, Ctrl+O, Ctrl+P）
tmux send-keys -t pi-test Escape

# 6. 回收会话
tmux kill-session -t pi-test
```

### 2. 发布验收规范的硬性要求

`.pi/skills/interactive-testing.md` 明确要求：
> *"For release smoke tests, start the tmux session with `-c /tmp` and replace `./pi-test.sh` with the absolute path to the release binary. Test both Node and Bun binaries separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test."*

- **不能在源码目录测**：必须在 `/tmp` 等与代码库无关的目录启动二进制，暴露可能存在的相对路径硬编码缺陷；
- **Node 与 Bun 产物分别实测**：防范不同 JS 运行时在系统绑定与打包行为上的细微差异；
- **必须等待完整回复**：“能启动不报错”不代表通过冒烟，必须完成从提交 prompt 到模型回复渲染收官的完整闭环。

同样的方法论也延伸到了原生桌面应用：`.github/workflows/pi-roam-mac-release.yml` 将打包后的 `Pi.app` 与 `Pi.dmg` 解包到全新 runner 中，脱离构建环境运行 `verify-release.sh`（Gatekeeper 签名与公证检查）、`smoke-app.sh`（逐个签名校验并实际启动应用内置 Pi）以及与前一日构建对比的内容预算报告（`contents.sh`）。

---

## 四、对现代 Agentic 工程的启示

1. **本地协议桩是独立产物端到端测试的关键**：
   用本地数十行 SSE 端点替代外部付费 API，即可把昂贵、脆弱的外部依赖转化为秒级自洽的二进制冒烟验证；
2. **受控虚拟终端是字符界面验收的最简方案**：
   通过轻量级 `tmux send-keys` 与 `capture-pane`，在真实 PTY 上注入输入并抓取屏显结果，是验证打包产物交互完整性的低成本手段。

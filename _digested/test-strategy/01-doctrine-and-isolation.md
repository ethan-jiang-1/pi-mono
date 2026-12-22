# 01 — 测试宪法与环境隔离机制：test.sh 与环境变量清洗

> **源码锚点**：
> - 根目录环境隔离运行器：`test.sh`（89 行）
> - CI 套件分发脚本：`scripts/test-suite.sh`
> - 本地开发无 Key 启动包装器：`pi-test.sh`（85 行）
> - 开发者与 AI 准则：`AGENTS.md`（"Commands" 章节）

---

## 一、Pi 测试体系的“三条铁律”

在很多 AI 项目中，测试环境往往处于未受控状态：开发者本地配置了环境变量、Git 凭据、SSH 密钥或缓存文件，导致测试在“我的电脑上能跑，在 CI 上挂掉”，或者反过来“在 CI 上能跑，在本地把真实数据覆盖”。

在 `pi-mono` 中，测试体系确立了三条不可违背的**测试铁律（The Iron Rules）**：

1. **零付费 Token 铁律（Zero Paid Tokens Rule）**：
   `AGENTS.md` 明确规定：
   > *"Never run the full vitest suite directly: it includes e2e tests that activate when endpoint/auth env vars are present. For all non-e2e tests, run `./test.sh` from the repo root. It runs `packages/*` only. ... For `packages/coding-agent/test/suite/`, use `test/suite/harness.ts` + the faux provider. No real provider APIs, keys, or paid tokens."*
   单元与集成测试必须在完全断绝大模型 API Key 的环境下执行。
2. **宿主无感知隔离铁律（Hermetic Environment Rule）**：
   测试无论在本地还是 CI 执行，都不得依赖开发者的真实 `~/.config`、`~/.gitconfig`、npm 配置或本机运行的本地模型服务，也不得在磁盘残留临时目录。
3. **确定性优先于真实性（Determinism over Authenticity）**：
   在常规回归流水线中，始终使用确定性的 Faux 状态机测试，严禁引入带网络延迟和概率性抽样的大模型真实调用。

---

## 二、解密 test.sh：进程级环境隔离管道（非 OS 内核沙箱）

Pi-mono 根目录下的 `test.sh` 仅有 **89 行**，通过“清零环境变量 + 白名单重建 + 隔离临时目录 + 退出自毁”实现轻量的**进程级环境隔离（Environment Isolation）**。

> **边界说明（必须与 OS 沙箱区分）**：`test.sh` 做到的是**环境与配置隔离（`env -i` + 独立临时 `HOME`/`TMPDIR`/`XDG_*`）**，**不是 OS 内核级物理沙箱**（没有 `sandbox-exec`、seccomp、chroot 或容器命名空间）。它阻断的是凭据环境变量泄漏、本机配置文件污染与磁盘临时目录残留，但**不限制被测进程的文件系统读写权限或系统调用**。

![test.sh 进程级环境隔离与白名单清洗架构](figures/01-hermetic-sandbox.svg)

```
[test.sh 启动]
     │
     ├── 1. mktemp -d 构造随机临时根目录: $TMPDIR/pi-test.XXXXXX
     ├── 2. 注入所有权标记文件: touch .pi-test-owned
     ├── 3. 注册 EXIT 清理钩子: trap cleanup EXIT（校验前缀、非软链与标记后 rm -rf）
     ├── 4. 组装白名单环境变量 test_env:
     │        ├── HOME / USERPROFILE / TMPDIR / XDG_* ──► 指向临时目录
     │        ├── LANG=C / LC_ALL=C / TZ=UTC ──► 固定区域与时区
     │        ├── GIT_* ──► 禁系统/全局配置、禁交互提示、禁编辑器挂死
     │        ├── NPM_CONFIG_* ──► 重定向至临时目录
     │        ├── PI_NO_LOCAL_LLM=1 / AWS_EC2_METADATA_DISABLED=true ──► 阻断本地与云探测
     │        └── 显式透传: Windows 必需变量、NODE_EXTRA_CA_CERTS、RUSTUP_HOME/CARGO_HOME、CI/GITHUB_ACTIONS
     └── 5. 清空环境并执行命令: env -i "${test_env[@]}" "$@"（无参数时默认 npm test）
```

### 1. 临时目录与所有权自毁守卫（Ownership & Cleanup Guard）

- **问题**：如果测试脚本简单地执行 `rm -rf "$test_root"`，一旦路径变量被破坏或指向软链接，会误删宿主目录。
- **解法**：`test.sh` 对临时目录做三重核验（路径前缀匹配 `"$temp_parent"/pi-test.*`、目录存在且非符号链接 `! -L`、目录内存在 `.pi-test-owned` 标记文件），任意一项不满足则拒绝删除并把退出码置为非零：
  ```bash
  temp_parent="${TMPDIR:-/tmp}"
  temp_parent="${temp_parent%/}"
  test_root="$(mktemp -d "$temp_parent/pi-test.XXXXXX")"
  touch "$test_root/.pi-test-owned" "$test_root/npm-userconfig" "$test_root/npm-globalconfig"

  cleanup() {
    local status=$?
    trap - EXIT
    case "$test_root" in
      "$temp_parent"/pi-test.*)
        if [[ -d "$test_root" && ! -L "$test_root" && -f "$test_root/.pi-test-owned" ]]; then
          rm -rf -- "$test_root"
        else
          printf "Refusing to remove unverified test directory: %s\n" "$test_root" >&2
          [[ $status -ne 0 ]] || status=1
        fi
        ;;
    esac
    exit "$status"
  }
  trap cleanup EXIT
  ```

### 2. Git 与 NPM 配置中立化

- **Git 中立化**：
  ```bash
  "GIT_CONFIG_NOSYSTEM=1"
  "GIT_CONFIG_GLOBAL=/dev/null"
  "GIT_TERMINAL_PROMPT=0"
  "GIT_ASKPASS=$git_askpass"   # type -P false
  "GIT_EDITOR=true"
  "GIT_SEQUENCE_EDITOR=true"
  ```
  彻底切断系统与全局 `~/.gitconfig`（如 GPG 自动签名、代理或全局模板）；禁止终端交互式密码询问；把 Git 编辑器重定向为 `true`，防止测试因拉起交互式编辑器而卡死。
- **NPM 配置与缓存隔离**：
  ```bash
  "NPM_CONFIG_USERCONFIG=$test_root/npm-userconfig"
  "NPM_CONFIG_GLOBALCONFIG=$test_root/npm-globalconfig"
  "NPM_CONFIG_CACHE=$test_root/cache/npm"
  ```
  npm 临时缓存与配置文件全部落入 `$test_root`，既不读宿主 `~/.npmrc`，也不与宿主缓存发生锁竞争。

### 3. 阻断本地模型与云元数据探测

```bash
"PI_NO_LOCAL_LLM=1"
"AWS_EC2_METADATA_DISABLED=true"
```

- `PI_NO_LOCAL_LLM=1`：强制禁止 Pi 探测本机运行的 Ollama 或本地 LLM 实例；
- `AWS_EC2_METADATA_DISABLED=true`：禁止 AWS SDK 在测试中探测 `169.254.169.254` 实例元数据，避免引入数秒无意义超时。

### 4. 受控透传项：工具链、代理证书与平台必需变量

`env -i` 会抹掉所有继承自父 Shell 的环境变量，但有四类运行基础设施必须显式透传，否则合法测试无法启动：

1. **Windows 进程必需变量**：`SystemRoot`、`SYSTEMROOT`、`WINDIR`、`COMSPEC`、`PATHEXT`（非空时透传，原生 Windows 拉起子进程所必需）；
2. **HTTPS 代理根证书（`NODE_EXTRA_CA_CERTS`）**：当宿主处于执行 HTTPS 流量检查的企业代理或受限环境中时，若 `NODE_EXTRA_CA_CERTS` 非空则透传，避免网络测试因自签名证书链报错；
3. **Rust 工具链路径（`RUSTUP_HOME` / `CARGO_HOME`）**：
   ```bash
   test_env+=("RUSTUP_HOME=${RUSTUP_HOME:-$HOME/.rustup}" "CARGO_HOME=${CARGO_HOME:-$HOME/.cargo}")
   ```
   `packages/env` 的测试会通过 Cargo 构建本地 `pi-env` daemon，而 Rust 工具链位于开发者的真实 `$HOME` 下；在 `HOME` 被改写为 `$test_root/home` 之前显式捕获这两项，避免每次跑测试都找不到工具链或重复下载；
4. **CI 检测标志**：`CI` 与 `GITHUB_ACTIONS`（仅在存在时透传，用于控制测试报告器输出格式与 runner 行为）。

### 5. 命令参数化与覆盖范围

`test.sh` 支持用位置参数替换被隔离执行的命令：

```bash
# Arguments replace the command run in the isolated environment (CI runs one suite: scripts/test-suite.sh <suite>).
[[ $# -gt 0 ]] || set -- npm test
echo "Running tests without API keys in isolated home: $test_root/home"
env -i "${test_env[@]}" "$@"
```

- **无参数调用（`./test.sh`）**：等价于在隔离环境中执行 `npm test`，仅覆盖 `scripts/*.test.*` 与 `packages/*`（`npm run test:scripts && npm run test --workspace packages --if-present`）；
- **带参数调用（如 `./test.sh scripts/test-suite.sh coding-agent`）**：在同一个 `env -i` 隔离壳里只执行指定套件或自定义命令。`.github/workflows/ci.yml` 的 macOS 矩阵正是通过 `./test.sh scripts/test-suite.sh "${{ matrix.name }}"` 运行四个分片，以在 CI 上还原本地 macOS 的隔离 home 与深层 `TMPDIR`（捕获 FSEvents、Unix socket 路径长度限制与调度时序差异）；
- **`apps/p2` 与 `apps/roam` 测试边界**：`apps/p2` 与 `apps/roam` 不在根目录 `./test.sh` 覆盖范围内，各自维护独立的 `npm test` 车道；`apps/roam` 的 4 步静态检查已纳入根 `npm run check`（见 [02-testing-tiers.md](02-testing-tiers.md)）。

---

## 三、解密 pi-test.sh：本地调试用 61 项凭据清洗包装器

除自动化测试用的 `test.sh` 之外，开发者或 Coding Agent 需要直接从源码启动交互式 Pi 进行手工或 `tmux` 调试时，仓库提供了 `pi-test.sh`（85 行，另有 Windows 版本 `pi-test.bat` / `pi-test.ps1`）。

### `--no-env` 显式抹除 61 个模型与云凭据变量

当传入 `--no-env` 时，`pi-test.sh` 会逐一 `unset` 61 个模型 API Key 与云平台凭据变量（对照 `packages/ai/src/env-api-keys.ts` 维护）：

```bash
if [[ "$NO_ENV" == "true" ]]; then
  unset ANTHROPIC_API_KEY ANTHROPIC_OAUTH_TOKEN ANTHROPIC_AUTH_TOKEN
  unset OPENAI_API_KEY AZURE_OPENAI_API_KEY AZURE_OPENAI_BASE_URL AZURE_OPENAI_RESOURCE_NAME
  unset GEMINI_API_KEY GOOGLE_APPLICATION_CREDENTIALS GOOGLE_CLOUD_PROJECT GCLOUD_PROJECT GOOGLE_CLOUD_LOCATION GOOGLE_CLOUD_API_KEY
  unset AWS_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_REGION AWS_DEFAULT_REGION AWS_BEARER_TOKEN_BEDROCK
  unset DEEPSEEK_API_KEY GROQ_API_KEY CEREBRAS_API_KEY XAI_API_KEY OPENROUTER_API_KEY MISTRAL_API_KEY
  unset KIMI_API_KEY MOONSHOT_API_KEY QWEN_TOKEN_PLAN_API_KEY XIAOMI_API_KEY ZAI_API_KEY ZAI_CODING_CN_API_KEY
  # ... 共 61 项，涵盖全部云凭据与第三方模型网关
  echo "Running without API keys..."
fi

RESOLVER_URL="$(node -p 'require("node:url").pathToFileURL(process.argv[1]).href' "$SCRIPT_DIR/packages/coding-agent/src/experimental/source-resolver.ts")"
node --import "$RESOLVER_URL" "$SCRIPT_DIR/packages/coding-agent/src/cli.ts" ${ARGS[@]+"${ARGS[@]}"}
```

与 `test.sh` 的 `env -i` 不同，`pi-test.sh --no-env` 保留了当前终端的交互环境（如 `TERM`、字体与路径），仅剔除计费凭据，并通过 `source-resolver.ts` 直接从 TypeScript 源码启动 CLI。

---

## 四、对 Coding Agent 研发的架构启示

1. **杜绝隐式环境依赖（Ambient Host Leakage）**：
   一旦测试依赖本机全局配置或凭据，Coding Agent 在不同机器上自愈就会遭遇不可复现的报错。白名单式的 `env -i` 环境重建以极低脚本成本保证任何机器的初始环境变量一致。
2. **明确说明隔离边界，不夸大安全承诺**：
   区分“测试环境隔离（防凭据/配置污染）”与“OS 安全沙箱（防恶意代码越权）”，避免团队误以为 `test.sh` 足以替代容器或内核隔离来运行不可信代码。
3. **退出即清理，支持高频迭代**：
   Agent 在修复循环中可能连续触发数十次测试。带 `.pi-test-owned` 校验的 `trap cleanup EXIT` 既避免误删，又保证每次运行结束磁盘零残留。

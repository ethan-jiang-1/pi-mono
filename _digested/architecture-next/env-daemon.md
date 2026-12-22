# pi-env：跨主机远程执行环境与 Rust 守护进程

把 Agent 的工具放到远程 GPU 主机、云开发机或没有公网 IP 的设备上运行，同时让 worker、会话数据库与模型凭证留在本地，难点不是“能 SSH 过去执行一条命令”，而是**语义等价（文件/错误码/监听与本地一致）、零前置安装、断线不杀终端、以及不在慢网络上传几十万条文件路径**。`@earendil-works/pi-env` 用一层 TS 客户端加一个无 async runtime 的 Rust 2024 单文件守护进程解这四个约束。

![ExecutionEnv 双路径与 Rust pi-env 守护进程通道](figures/env-daemon-tunnel.svg)

先记住四条关键边界：

- **依赖方向是 `packages/env → packages/durable`**：`pi-env` 实现了 Durable 的 `ExecutionEnv`，并强制通过 `registerEnvConformance` 与随机差分测试锁死与 `NodeExecutionEnv` 的语义等价。
- **Linux 下 `pi-env` 故意忽略 `XDG_*` 环境变量**：登录 shell、纯 `ssh host cmd`、cron 与 systemd 的环境变量各不相同，忽略 `XDG_*` 才能确保始终访问同一份注册状态（`pi-roam` 自身仍遵循 `XDG_*`）。
- **双平台持久终端（`keptPty`）与 Windows ConPTY**：Unix 与 Windows（内嵌 Microsoft `OpenConsole.exe` / `conpty.dll`）均支持 `keptPty`（`pi-env hold`），但在默认 `KillMode=control-group` 的 systemd 用户服务下重启 `pi-env agent` 仍会连带终止其 cgroup 内的 holder。
- **源码检出不包含预打包 `bin/` 二进制**：仓内直接运行 `apps/p2` / `apps/roam` 或测试文件补全前，必须先执行 `npm --prefix packages/env run build:daemon`；发布包与 `apps/roam-mac` 由 workflow 直接从发布 commit 构建（`env-daemons.yml` 带 `stamp`）。

---

## 深水区：双语言架构、三传输模式、能力矩阵与平台路径

> **定位（硬事实）**：`@earendil-works/pi-env`（`packages/env/`，**13** 个 TS 源码文件、**5** 篇 docs md、**16** 个测试文件 + Rust 2024 `packages/env/daemon/`）为 `@earendil-works/pi-durable` 提供跨主机与本机增强的 `ExecutionEnv` 实现。代理工具在目标机器上执行，而 Durable worker、会话存储与模型凭证留在本地。包内仅声明两个工作区依赖：`@earendil-works/chord` 与 `@earendil-works/pi-durable`，暴露单一入口 `.`。

## 它解决什么问题

Durable 的 `NodeExecutionEnv` 假定文件系统、子进程与监听都在同一台 Node 进程所在主机上执行。一旦用户要在远程 GPU 主机、云开发机、Termux 设备或家庭电脑上运行工具，同时保持控制面（worker、数据库、API 密钥）留在本地，就需要一层满足以下硬约束的远程执行桥（解释）：

1. **语义等价而非近似模拟**：`RemoteExecutionEnv` 的文件读写、目录遍历、错误码映射、命令退出码、spill 溢出与目录监听必须与远程运行 `NodeExecutionEnv` 一致（仅诊断文案允许不同），并通过 Durable 环境一致性测试与随机差分测试强制验证。
2. **零远程前置安装**：目标机不需要预装 Node、Python 或特定 shell 工具——单文件静态/低依赖 Rust 守护进程按 SHA-256 投递，启动即工作。
3. **支持无入站端口与长连接**：除传统 SSH 引导外，还需支持设备主动出站连接中继（`pi-env agent` + Radius）以及断线不死的持久终端（`keptPty`）和远程 MCP stdio 管道（`openProcess`）。
4. **大数据量本地化处理**：文件树枚举（`listFiles`）与模糊搜索（`openFileSearch`）必须在文件所在的守护进程内完成，仅把筛选后的最佳匹配传回客户端，避免把数十万文件路径灌过网络。

## 双语言架构与协议骨架

### TypeScript 客户端层（`packages/env/src/`）

| 模块 | 核心导出 | 职责 |
|---|---|---|
| `connection.ts` | `Connection`、`Transport`、`TransportEvents`、`RemoteError`、`isConnectionLost`、`nodePlatform` | 管理守护进程生命周期（`command` 子进程或自定义字节流 `transport`）、帧编解码、5 s 保活与断线清理 |
| `remote-env.ts` | `RemoteExecutionEnv` | 完整实现 Durable `ExecutionEnv`，负责路径解析、abort 检查点、错误码映射与分块读写 |
| `list-files.ts` | `LocalExecutionEnv` | 组合 `NodeExecutionEnv` 与本机 `pi-env` 守护进程的 `listFiles` / `openFileSearch`，消除本地与远程文件搜索逻辑分叉 |
| `ssh.ts` | `connectSsh`、`sshConnection`、`detectPlatform`、`deployDaemon`、`runDaemon`、`scanHostKey`、`acceptHostKey`、`forgetHostKey`、`localDaemon`、`packagedDaemon` | SSH 主机密钥校验、系统探测、按 SHA-256 部署与一次性远端守护进程调用 |
| `terminal.ts` | `openTerminal`、`attachTerminal`、`listTerminals`、`closeTerminal`、`RemoteTerminal` | 交互式 PTY 与 `keptPty` 持久终端的创建、重连、列举与关闭 |
| `process.ts` | `openProcess`、`RemoteProcess` | 纯管道子进程（stdin/stdout/stderr 原始字节流），供远程 MCP server 等 stdio 协议程序使用 |
| `file-search.ts` | `openFileSearchOver` | 封装 `searchOpen`/`searchQuery`，对接 Durable `ExecutionEnv.openFileSearch` |
| `watch.ts` | `RemoteWatcher` | 对接 Durable `FileWatcher`（`stop(context)` 与 `{ kind: "paths" \| "overflow" \| "failed" }` tagged 事件），断线重连后自动恢复并报告 `overflow` |
| `paths.ts` | `piFoldersOn`、`envPathsOn`、`remoteToolsDir` | 与 Rust 端共用规范的跨平台目录计算，由 `packages/env/docs/platform-paths.json` 双端对齐验证 |

### Rust 2024 守护进程（`packages/env/daemon/`）

守护进程采用 **Rust Edition 2024**（`packages/env/daemon/Cargo.toml`），发布构建开启 `lto = true`、`codegen-units = 1`、`strip = true`，**不引入异步运行时**（每个连接会话独立线程，文件操作使用固定线程池，`exec`/`pty`/`process`/`watch` 各自独占线程）。所有外部 crate 精确锁定版本号（`=version`）：

- **文件系统与检索**：`ignore`（`fd`/ripgrep 同源 `.gitignore` 规则遍历）、`nucleo-matcher`（fzf 风格模糊排序）、`notify`（原生文件事件）、`encoding_rs`（WHATWG UTF-8 流式解码）。
- **网络与中继安全**：`rustls` + `aws-lc-rs`（带 `prebuilt-nasm`）+ `webpki-roots`（TLS 与后量子混合密钥交换）、`tungstenite`（WebSocket 握手与帧）、`httparse`（HTTP/1.1 请求/响应头解析）、`serde_json`（协议帧与配置）。
- **平台系统调用**：Unix 侧 `libc`，Windows 侧 `windows-sys`（Job Objects、文件/IO/安全 API）。

### 二进制帧协议（Version 1，`packages/env/docs/protocol.md`）

1. **同步行**：远程 shell 启动脚本可能向 stdout 写入杂散文本，因此守护进程（`pi-env serve --token <hex>` 或 `pi-env agent` env 通道）首行固定输出 `PI-ENV <token>\n`，客户端丢弃其前全部字节，此后进入纯帧流。
2. **帧布局（大端序，单帧上限 16 MiB）**：`u32 length | u8 type | u32 id | u32 jsonLength | UTF-8 JSON | raw bytes`。6 种帧类型：`1=request`、`2=result`、`3=error`、`4=event`、`5=cancel`、`6=ping`。大文件传输由客户端分片。
3. **调度与保活**：
   - 控制面优先：`result`、`error`、`ping` 与 `watch` 事件优先于积压的命令输出发送；超过 64 KiB 的大 payload 结果排在普通输出之后，防止慢链路阻塞交互响应。
   - 顺序保真：`ptyWrite`、`ptyResize`、`ptyForeground`、`processWrite`、`processCloseStdin` 由读帧线程按到达顺序直接处理，保证按键与协议消息不乱序。
   - 双向 5 s `ping`；守护进程在 `hello` 握手后才开始 30 s 静默超时（`#12648`，启动本身仅受 60 s 上限约束），stdin EOF 或收到 `SIGTERM`/`SIGINT`/`SIGHUP` 时先终止全部已启动的进程组/会话再退出（`keptPty` 仅分离 attachment，不杀业务进程）。

## 双传输模式：SSH Bootstrap 与 `pi-env agent`

### 模式一：SSH 引导与部署（`packages/env/src/ssh.ts`）

- **严格信任边界**：通过 `scanHostKey` / `acceptHostKey` / `forgetHostKey` 管理应用私有 `knownHostsFile` 与 `hostKeyAlias`（变更密钥必须显式移除旧记录）。`ssh` 强制启用 `BatchMode`、`ConnectTimeout=15`，关闭一切转发、locale 透传及额外主机密钥信任源（`KnownHostsCommand none`、`VerifyHostKeyDNS no`、`UpdateHostKeys no`）。
- **认证与连接复用选项**：
  - `SshTarget.identityAgent`：指定应用自有 `ssh-agent` socket，此时仅允许公钥认证（禁用 GSSAPI、host-based、PKCS#11、keyboard-interactive）；配合 `identityFile` 指定公钥可限定只出示该密钥。
  - `SshTarget.controlPath`：复用应用自己维护的 SSH master socket（`ControlMaster=no`），连接本身无需再次携带凭证。
  - `SshConnectOptions.binary`：可传入普通路径或函数 `(remote) => ...`，让打包了多平台守护进程的应用在探测远端系统后再动态选取二进制。
- **按 SHA-256 部署与生命周期**：
  - `connectSsh(target, options)` 立即探测远端平台、将缺失的守护进程以 `pi-env-<sha256>`（Windows 加 `.exe`）部署到 `remoteToolsDir(remote)` 并在每次启动前校验哈希；`sshConnection(target, options)` 则延迟到首次操作才执行探测、部署与连接。
  - `command` 与 `transport` 都会接收 `AbortSignal`；调用 `await connection.close()` 会中止进行中的探测/上传并等待守护进程彻底退出或 `Transport.close()` 返回的 Promise 落定。
  - `runDaemon` 通过 SSH 一次性执行已部署的守护进程并透传参数与 stdin（用于远程执行 `pi-env install` 等命令）。
  - Windows 远端通过 PowerShell 完成探测与部署，启动守护进程走默认 shell（`cmd.exe` 或 PowerShell），并拒绝非绝对 home 路径及包含 `cmd.exe` 元字符的路径。

### 模式二：`pi-env agent`（Radius 中继宿主，`packages/env/docs/agent.md`）

`pi-env agent` 把同一个二进制变成常驻用户服务，主动出站连往 Radius 中继（默认 `https://radius.pi.dev`；`http://`/`ws://` 仅允许 loopback 地址用于本地开发与测试），使无公网 IP / 无入站 SSH 端口的机器对所有者持久可达：

- **混合后量子 TLS（`X25519MLKEM768`）**：HTTPS/WSS 通道经由 `rustls` + `aws-lc-rs` 优先协商混合后量子密钥交换 `X25519MLKEM768`，防范“先截获、后解密”威胁（连接承载 refresh token 与所有会话命令及文件）；若网关不支持，则在同一次往返退回 X25519 或 TLS 1.2。
- **注册与用户服务安装**：提供 `install`、`enroll`、`agent`、`status`、`uninstall`、`paths` 子命令。
  - 注册支持 `--code` / `--code-stdin`（按 Radius 响应自动处理 `server_id_claimed` 换新 ID 与 `server_id_mismatch` 绑定既有 ID）或 OAuth device flow；access token 过期前 5 分钟自动刷新，刷新前校验磁盘 `credentials.json` 未被重新注册覆盖。
  - `install` 支持 `--managed-by NAME`（写入 `agent.json` 并由 `status` 输出）、`--force` 与禁止降级（仅当未安装、版本未知或新版本更高时替换，CI 构建版本形如 `<release>-build.<YYYYMMDDhhmm>`），无变化时不重启服务；`uninstall` 改为先向 Radius `POST /v1/oauth/revoke` 吊销授权再删除本地文件（提供 `--keep-registration` 与 `--force`）。
  - `install` 先停止旧服务与运行中 agent、原子替换 `<data>/bin/pi-env` 并安装对应平台用户服务：Linux `systemd-user`（含 `loginctl enable-linger`）、macOS `launchd` LaunchAgent（`gui/$UID` 回退 `user/$UID`）、Windows `schtasks` 计划任务 XML、Android `termux` boot 脚本（后两者目前文档标注为编译通过但未实机验证）。POSIX 下每次启动先运行 `$SHELL -l -c 'env -0'` 捕获完整登录环境变量（解决服务管理器 PATH 残缺问题）。
- **双类通道多路复用（host protocol `pi-server.host.v5`）**：
  - **Env 通道（`pi-server.channel.v1`）**：仅限所有者（且不含浏览器 `request`/`public_origin`，防止同源网页借 cookie 劫持机器）。首帧文本头 `{"type":"pi-env","token":"<hex>"}` 替代 `--token`，后续二进制 WebSocket 消息即标准 `serve` 帧流，客户端通过 `new Connection({ transport })` 接入；会话额外宣告 `hello.features` 中的 `forwards` 能力。
  - **HTTP/WS 端口转发代理**：支持私密（`fwd--`）与公开（`pub--`）两种 Radius origin，经 `forwards` / `forwardSet` / `forwardRemove` 持久化到 `forwards.json`（上限 50 条）。内置三道安全防线：
    1. 匿名访客配额限制（最多 8 个 WS 通道与 32 个并发 HTTP 请求，防止耗尽 Radius 给单机的 32 WS / 128 HTTP 额度），转发变更或取消公开时立即关闭访客通道；
    2. 同站 cookie 防护（`packages/env/daemon/src/agent/origin.rs`）：拒绝来自其他 Radius 页面或公开转发页的非 GET/HEAD 请求及跨转发 WS 升级，阻断 `SameSite=Lax` 跨机器越权；
    3. 响应头上限保护：拒绝状态码越界或超过 15 KiB 的响应头（低于 Radius 16 KiB `maxControlMessageBytes` 上限），避免本地异常服务导致整条 host 连接被中继断开。

### 模式三：`pi-env http`（远端 HTTP/1.1 代理模式，`packages/env/docs/http.md`）

`pi-env http --token <hex>` 是同一二进制的独立模式（类似 `pi-env hold`），通过既有 `process` 操作运行在目标机上，使客户端经由远端机器的 VPN / `localhost` 发出标准 HTTP/1.1 请求（首个消费者为 URL 形式的 MCP server 与其 OAuth 登录）。TypeScript 侧提供 `connectionFetch(connection, options)`（标准 `fetch` 适配）与 `openHttp(connection, options)`；响应体受 **1 MiB** 窗口（`httpCredit`）背压控制，回环地址绕过代理，支持系统信任库、`https_proxy`/`http_proxy`/`no_proxy`、30 s 空闲连接复用与 `hello.features: ["http"]`。

## 核心能力面（对齐并扩展 Durable `ExecutionEnv`）

客户端与守护进程的职责划分严格遵循 `packages/env/docs/semantics.md`：客户端负责远程平台规则的路径解析（`~`、`file://`、Windows 盘符相对 `cwd`）、abort 检查点、Node 风格 `FileError` 映射、512 KiB 分块写入与行读取器；守护进程负责系统调用、进程组/会话隔离、spill 溢出文件、输出窗口限流、`encoding_rs` 解码与文件索引。

各增量能力通过 `hello.features`（`listFiles`、`process`、`fsyncdir`、`search`、`keptPty`、`pty`、`http` 及 agent 专属 `forwards`）做特性协商，旧版守护进程返回 `not_supported` 供上层回退：

| 能力 | 协议 / API | 核心机制与平台边界 |
|---|---|---|
| 目录落盘 `fsyncdir` | `RemoteExecutionEnv.flushDir` / `fsyncdir` | 实现 Durable `FileSystem.flushDir`；POSIX 使用只读 `O_DIRECTORY` 打开（遇 FIFO 直接 `not_directory` 不阻塞）；Windows 因需写权限打开，打开前后双重检查类型避免把只读文件误报为 `permission_denied` |
| 原始管道进程 `openProcess` | `openProcess()` → `RemoteProcess`（`process`/`processWrite`/`processCloseStdin`） | 无 PTY 回显、无换行转换、stdout/stderr 分流原始字节，专为远程 MCP stdio server 设计，**全平台（含 Windows）可用**；进程退出或断线时清理整个进程组（Unix）或专属 Job Object（Windows，挂起创建后入 job，避免父进程早退后孙进程逃逸）；Windows 拒绝直接运行 `.cmd`/`.bat` 需经 `cmd.exe` |
| 持久终端与 Windows ConPTY | `openTerminal({ keep: { scope, tag? } })`、`attachTerminal`、`listTerminals`、`closeTerminal`、`RemoteTerminal.foreground()` | Unix 与 Windows（内嵌 `OpenConsole.exe` / `conpty.dll`）均支持 `keptPty`（`pi-env hold` 独立持有 PTY 与 4 MiB 环形缓冲，退出保留 24 小时；Windows 元数据存 `<TEMP>\pi-env-<user>` 并经私有 named pipe 访问）。`RemoteTerminal.foreground()` 与 `ptyForeground` 为 tagged `TerminalForeground`（`{ kind: "program" }` / `{ kind: "job", pid, name? }` / `{ kind: "unknown" }`，Windows 固定返回 `unknown`） |
| 守护进程命令执行 `DaemonCommandsExecutionEnv` | `DaemonCommandsExecutionEnv` | 继承 `LocalExecutionEnv`，文件操作仍在 Node，命令改为经本机 daemon 执行（确保 Windows 下超时/abort 杀尽整棵进程树） |
| 守护进程内模糊检索 `openFileSearch` | `RemoteExecutionEnv.openFileSearch` & `LocalExecutionEnv.openFileSearch`（`searchOpen`/`searchQuery`） | 守护进程后台遍历构建紧凑内存树（约 40 字节/条目，默认上限 500,000，不跟随 symlink，按深度优先且隐藏目录惩罚 +3 层，`defer` 列表如 `node_modules` 仅在查询点名时再展开），在文件旁直接以 `nucleo-matcher` 按 fzf 语法评分并输出 UTF-16 `marks` 高亮偏移；目录前缀（如 `src/ma`）直接限定子树，仅 top-N（默认 20，上限 200）跨越连接 |
| 目录树枚举 `listFiles` | `RemoteExecutionEnv.listFiles` & `LocalExecutionEnv.listFiles` | 基于 `ignore` crate 遵守 `.gitignore`、`.git/info/exclude` 与全局 excludes，默认排除 `.git`、不跟随 symlink，受 `maxEntries`（50,000）/ `maxBytes`（4 MiB）/ `timeoutMs`（10 s）约束并带 `truncated` 标志；`LocalExecutionEnv` 通过本机守护进程复用完全一致的实现 |
| 监听与行扫描 `watch` / `scanLines` | `RemoteWatcher` / `scanLines` | 守护进程内置 Durable `NodeFileWatcher` 移植版（`notify` 原生事件仅触发防抖快照对比，Windows 与网络/FUSE 文件系统回退轮询并支持 `overflow` 降级）；`scanLines` 在远端按块扫描行偏移并支持块间取消 |
| 命令执行与 Windows Git Bash 兼容 | `exec` | 支持输出窗口（`window` 合并限速并上报 `skipped`）与 `spill` 溢出日志；会话级清理覆盖 shell 后台作业（Linux 优先 `pidfd_open` 防 PID 复用竞态）；Windows 字符串命令经 Git Bash 运行并通过 **`PI_BASH_COMMAND`** 环境变量传参，子进程仅继承自身 stdio 句柄避免后台进程拖住 SSH |

## 平台路径规范（`packages/env/docs/paths.md` 与 `packages/env/src/paths.ts`）

Pi 生态工具（`pi-roam`、`pi-env`、原生壳）统一将配置、数据、日志状态与缓存放入各操作系统标准目录。**所有子目录在全平台统一小写，Windows 的配置目录统一为 `<home>\.config\pi`**，`EnvPaths.uploads` 也已纳入类型化路径：

| 用途 | macOS | Linux / Android | Windows |
|---|---|---|---|
| Pi 家族配置目录（`piFoldersOn().config`） | `~/.config/pi` | `$XDG_CONFIG_HOME/pi`（默认 `~/.config/pi`） | `<home>\.config\pi` |
| Pi 家族数据目录（`piFoldersOn().data`） | `~/Library/Application Support/Pi` | `$XDG_DATA_HOME/pi`（默认 `~/.local/share/pi`） | `%LOCALAPPDATA%\Pi` |
| `pi-env` 数据目录（注册、凭证、`forwards.json`、服务二进制） | `~/Library/Application Support/Pi/env` | `~/.local/share/pi/env` | `%LOCALAPPDATA%\Pi\env` |
| `pi-env` 状态目录（`agent.log`、`status.json`） | `~/Library/Logs/Pi/env` | `~/.local/state/pi/env` | `%LOCALAPPDATA%\Pi\logs\env` |
| SSH 远端部署 Tools 目录（`remoteToolsDir()`） | `~/Library/Application Support/Pi/tools` | `~/.local/share/pi/tools` | `%LOCALAPPDATA%\Pi\tools` |

三条关键设计规则（硬事实）：

1. **`pi-env` 在 Linux / Android 上故意不读 `XDG_*` 环境变量**：虽然 `piFoldersOn()`（供 `pi-roam` 使用）在 Linux/Android 上遵循绝对路径的 `XDG_*_HOME`，但 `envPathsOn()` 与 Rust `paths.rs` 刻意忽略 `XDG_*`（若检测到会导致目录漂移的 `XDG_DATA_HOME`/`XDG_STATE_HOME` 则打印警告）。原因是 `pi-env` 会从登录 shell、非交互 `ssh host cmd`、cron 与 systemd 等环境各异的上下文调用，必须保证始终定位到唯一一份注册状态；Windows 的 `%LOCALAPPDATA%` 跨进程一致，因此生效。
2. **旧布局兼容**：替代了旧版 `~/.pi/mobile/tools`（SSH 部署）与 `~/.pi/env`（agent 状态）。已存在 `~/.pi/env/agent.json` 的旧机器继续沿用旧目录（除非新平台数据目录也完成注册，此时新目录胜出）；旧 `~/.pi/mobile/tools` 留置不删，新部署写入 Tools 目录。`--state DIR` 可将全部文件集中到单一目录，`pi-env paths [--json]` 打印解析结果。
3. **长路径 Unix Socket 短链**：针对 macOS 103 字节 / Linux 108 字节 socket 路径限制，`pi-roam` 的 `Application Support` 路径超限时在每用户临时目录（macOS `DARWIN_USER_TEMP_DIR` / Linux `$XDG_RUNTIME_DIR`）建立短符号链接指向真实数据目录。

## 跨平台构建、验证矩阵与消费方

- **8 目标预编译守护进程（`.github/workflows/env-daemons.yml`）**：在原生 runner 上构建 8 个目标并随 npm 包打入 `bin/`：
  - Linux musl：`x86_64-unknown-linux-musl`（`linux-x64`）、`aarch64-unknown-linux-musl`（`linux-arm64`）
  - Android NDK 27：`aarch64-linux-android`（`android-arm64`）、`x86_64-linux-android`（`android-x64`）
  - macOS：`aarch64-apple-darwin`（`darwin-arm64`）、`x86_64-apple-darwin`（`darwin-x64`）
  - Windows MSVC（`-C target-feature=+crt-static`，免装 VC++ 运行库）：`x86_64-pc-windows-msvc`（`windows-x64`）、`aarch64-pc-windows-msvc`（`windows-arm64`）
- **跨系统一致性与差分验证（`.github/workflows/env.yml`）**：
  - 源码构建测试覆盖 5 种 OS runner（Linux x64/arm64、macOS arm64、Windows x64/arm64），执行 `cargo fmt --check`、`cargo clippy --locked --all-targets -- -D warnings`、`cargo test --locked`，并运行 Durable `env-node*` / `tools-read-differential` 与 `packages/env` 全量 vitest 套件（含随机操作序列与 `NodeExecutionEnv` 差分比对）；Windows runner 额外启动本地 OpenSSH Server，分别在 `cmd.exe` 与 PowerShell 作为默认 shell 时跑通真实 SSH 引导测试（`test/ssh-external.test.ts`）。
  - 发布产物校验对 6 个桌面/服务器 release 二进制（含 Apple Silicon Rosetta 跑 `darwin-x64`）通过 `PI_ENV_DAEMON` 实跑全量测试，并用 `npm pack --dry-run` 校验 8 个二进制齐全且不含 `src/`、`daemon/`、`test/`。
- **源码检出本地构建规则（`AGENTS.md`）**：仓库源码检出中不含预打包 `bin/` 二进制；运行 `apps/p2`（或其 `@` 文件补全测试）前，以及修改 `packages/env/daemon/` 后，必须运行 `npm --prefix packages/env run build:daemon`（`localDaemon()` 自动回退至 `daemon/target` 下最新构建）。
- **工作区消费方**：`packages/` 层无包依赖 `pi-env`；消费方位于应用层——`apps/p2`、`apps/roam` 以及原生壳 `apps/roam-mac`。Mac 应用与 Pi Roam CLI 安装由 workflow 直接从发布 commit 构建 `pi-env` daemon（`env-daemons.yml` 带 `stamp`），不再从 npm 搬运 pin。

## 源码锚点

- `packages/env/README.md` 与 `packages/env/package.json`：使用模型、导出入口与 `build:daemon` 脚本
- `packages/env/docs/protocol.md`、`semantics.md`、`agent.md`、`paths.md`、`http.md`：协议、语义对齐、Radius 中继宿主、跨平台路径规范与远端 HTTP/1.1 模式
- `packages/env/src/`（**13** 文件）：含 `http.ts`、`connection.ts`、`remote-env.ts`、`ssh.ts`、`terminal.ts`、`process.ts`、`file-search.ts`、`list-files.ts`、`watch.ts`、`paths.ts`、`errors.ts` 等
- `packages/env/daemon/Cargo.toml` 与 `packages/env/daemon/src/`：Rust 2024 守护进程、`agent/`、`kept/`、`search.rs`、`pty.rs`、`process.rs`、`exec.rs`、`watch.rs`、`paths.rs`
- `.github/workflows/env-daemons.yml`、`.github/workflows/env.yml`：8 目标构建（含发布 commit `stamp`）与跨平台一致性验证

---

## 版本史

<!-- archive -->
- **v1.0.4**：首次发布 `@earendil-works/pi-env`，提供 `RemoteExecutionEnv`、`Connection`、Rust 守护进程与 SSH bootstrap（含 `scanHostKey`/`acceptHostKey`/`forgetHostKey` 与 SHA-256 部署）。
- **v1.2.0**：新增 `listFiles`、`LocalExecutionEnv`、`nodePlatform()` 及 Unix 交互式 PTY（`openTerminal`/`ptyForeground`）。
- **v1.5.0 → v1.5.1**：`RemoteWatcher` 全面对齐 Durable tagged union（`stop()` + `kind`）；守护进程响应 `SIGTERM`/`SIGINT`/`SIGHUP` 清理进程组；新增跨平台 `openProcess()`（支持 Windows Job Object）及 `ConnectTimeout=15` 与本地超时强制中止。
- **v1.6.0 → v1.7.0**：修复慢链路上进程退出后尾部管道输出丢失及长行二次方重扫描（#12224）；Unix 升级为会话级进程清理（覆盖 shell 后台作业，Linux 用 `pidfd_open`）。
- **v1.8.0**：新增 `flushDir`/`fsyncdir`（#12683）、`pi-env agent`（Radius 中继宿主 + 端口转发 + 用户服务安装）、`Connection({ transport })`、`runDaemon` 与 Windows Git Bash `PI_BASH_COMMAND` 修复（#12704）。
- **v1.9.0 → v1.9.1**：新增 `SshTarget.{identityAgent,controlPath}`、动态 `binary(remote)`、`Connection.close()` 等待彻底清理、`pi-env agent` 启用混合后量子 TLS（`X25519MLKEM768`）；v1.9.1 新增守护进程内模糊文件检索 `openFileSearch`（`nucleo-matcher`）与 Unix 持久终端 `keptPty`（4 MiB 环形缓冲）。
- **v1.10.0**：全面迁移至操作系统标准目录布局（`docs/paths.md`、`pi-env paths`、`piFoldersOn`/`envPathsOn`/`remoteToolsDir`），替代旧版 `~/.pi/mobile/tools` 与 `~/.pi/env`（保留既有旧机器注册）；优化 `searchQuery` 浅层前缀排序与 Windows `cmd.exe` 路径安全检查。
- **v1.11.0**：`RemoteTerminal.foreground()` 与 `ptyForeground` 返回 tagged `TerminalForeground`（Breaking）；新增 `pi-env http`（`connectionFetch`/`openHttp`/`docs/http.md`）、Windows ConPTY & kept terminals、`DaemonCommandsExecutionEnv`、`EnvPaths.uploads`、`install --managed-by/--force` 防降级、`uninstall` 先向 Radius 吊销授权；全平台子目录小写、Windows 配置目录 `<home>\.config\pi`；30 s 静默超时改为 `hello` 后起算（`#12648`）；Windows Job Object 挂起入组修复进程逃逸与 stdio 泄漏。详见 [_change_log/0021](../_change_log/0021-v1.10.0-to-v1.11.0.md)。
<!-- /archive -->

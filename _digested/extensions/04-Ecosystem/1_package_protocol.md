# 1. 包协议：生态的"公路系统"（官方基建详解）

> 本篇是 04-Ecosystem 总览中"官方基建"的展开——`pi install` 到 `pi.dev` 目录之间的**完整协议细节**。全部硬事实核对自 `packages/coding-agent/docs/packages.md` 与 `packages/coding-agent/docs/extensions.md`。

## 一句话

一个 pi 包 = npm/git/URL/本地路径上的一个目录 + `package.json` 里的 `pi` manifest（或约定目录），装进用户级或项目级 settings，pi 启动时发现并加载其中的四类资源。协议的全部设计都围绕两个词：**可 pin（可复现）** 和 **可隔离（不互相污染）**。

## 四种 source，对应的信任与更新模型

| Source | 例 | 存储位置 | 更新语义 |
|--------|-----|----------|----------|
| **npm** | `npm:@example/pi-tools@1.0.0` | Pi npm 目录（用户级 `~/.pi/agent/npm/`、项目级 `.pi/npm/`） | **版本化 spec 被 pin**，`pi update --extensions` 不移动它；未 pin 的 spec 才随 update 更新 |
| **git** | `git:github.com/example/pi-tools@v1` | Pi git 缓存目录 | tag 与 commit 均被 pin；`pi update --extensions` 只 **reconcile** 到配置的 ref 不前移，升级需显式改 ref |
| **URL** | `https://github.com/example/pi-tools` | 同 git | 按 git source 处理 |
| **本地路径** | `./pi-tools` | 不复制，直接引用 | 相对路径**相对包含它的 settings 文件解析**；指向单文件时按单 extension 加载，目录才按包发现规则走 |

细节点：

- **启动容错**：配置包在启动时若安装失败（如离线无法访问 registry），Pi 会发出警告、跳过该包资源并继续启动，下次启动或 `/reload` 再重试；显式命令 `pi install` 与 `pi update --extensions` 仍返回非零退出码。
- **`-e` 临时包缓存**：`pi -e npm:@example/pi-tools` 将包缓存于 `~/.pi/agent/tmp/extensions/`，并在每次启动与 `/reload` 时检查更新（精确 pin 版本如 `@1.2.3` 或已检出的 commit hash 不重复检查；离线或检查失败时回退本地缓存）。
- **包身份去重**：npm 包按包名识别，git 包按不含 ref 的仓库 URL 识别，本地包按解析后的绝对路径识别，避免同一包因等价声明被加载两次。

## manifest 与发现

`package.json` 中的 `pi` manifest 包含四个资源数组（`extensions`/`skills`/`prompts`/`themes`），路径相对包根目录，支持 glob 与 `!` 排除（点前缀目录或符号链接目录需显式列出）。没有 `pi` manifest 时按约定目录自动发现：`extensions/` 收 `.ts`/`.js`、`skills/` 递归找 `SKILL.md` 目录、`prompts/` 收 `.md`、`themes/` 收 `.json`。声明式资源轴的细节见 [2.5](../02-Expansion/2.5_declarative_resources.md)。

画廊元数据同属 manifest：`keywords` 包含 `"pi-package"` 即进入 [pi.dev/packages](https://pi.dev/packages)，可选 `pi.image` 与 `pi.video` 字段提供预览。

## 依赖规则：隔离是显式设计

- 第三方运行时依赖 → 放 `dependencies`（`devDependencies` 不会在安装时装入）；Pi 安装 npm 或 git source 时自动安装其运行时依赖。
- **宿主提供的核心包（host-provided）** 必须放入 `peerDependencies` 且范围为 `"*"`，**禁止打包、禁止放进 `dependencies`**（`packages/coding-agent/docs/packages.md` "Declare dependencies"）：
  - `@earendil-works/pi-ai`
  - `@earendil-works/pi-agent-core`
  - `@earendil-works/pi-coding-agent`
  - `@earendil-works/pi-tui`
  - `typebox`
  Pi 在托管安装 npm/git 包时会抑制 peer 自动安装，避免物理副本绕过扩展模块映射产生重复类、注册表和初始化开销；若误列进 `dependencies`，Pi 会报扩展警告。
- **TypeBox 写法与 `pi-schema` 运行时校验**（`packages/coding-agent/docs/extensions.md` "Available Imports" & "Tool parameter schemas and TypeBox"）：
  - 新代码请直接 `import { Type } from "typebox"`（已发布的 `@earendil-works/pi-ai` 不再重导出 TypeBox 的 `Type`/`Static`/`TSchema`；Pi 进程内的扩展虚拟模块仍为旧代码保留桥接，旧名 `@mariozechner/*` 与 `@sinclair/typebox` 也映射至同一宿主模块）。
  - 工具参数运行时校验统一由 **`@earendil-works/pi-schema`** 以 JSON Schema 语义执行（并附带宽松强制转换：数字字符串转数字、`"true"` 转 `true`、单值转单元素数组、可选字段中的 `null` 丢弃）。JSON Schema 之外的 TypeBox 特性不生效：`Type.Refine()` 不跑、`Type.Codec()` 不解码、`Format.Set()` 自定义 format 不检查（标准 format 以及 `url` / `json-pointer-uri-fragment` 仍校验）。详见 [1.3 的“TypeBox 退场后的三层事实”](../../agent/01-Anatomy/1.3_Tool_Registry.md#参数-schematypebox-退场后的三层事实v150)。
- **依赖其他 pi 包** → 必须打包进发布的 tarball 并通过 `node_modules/...` 资源路径引用。
- **底层隔离保证**：已安装包在独立模块根下加载，不同包之间不共享未声明依赖，同名依赖的不同版本可共存。

## 过滤、启停与作用域

- settings 中支持对象形式精准过滤包内资源：`{ source: "npm:@example/pi-tools", extensions: ["extensions/*.ts", "!extensions/legacy.ts"], skills: [], prompts: ["prompts/review.md"] }`（支持省略、`[]`、`!pattern`、`+path`、`-path`）。
- 交互式启停：运行 `pi config`（或 `pi config --local`）启停已发现资源及 Pi 的内置扩展。
- 作用域：`pi install` 默认写用户级 `~/.pi/agent/settings.json`，`-l` / `--local` 写项目级 `.pi/settings.json`；项目级包仅在授予 **project trust** 后安装和加载。同一包同时出现在用户与项目 settings 时，项目条目默认替换用户条目（设 `autoload: false` 时改为在用户包上做增量过滤）。

## 安全立场（协议不背书内容）

`packages/coding-agent/docs/packages.md` 明确提示安全边界：包内的扩展代码拥有宿主进程完整权限，skill 也可指示模型运行可执行程序——安装第三方包或授予项目 trust 前必须审查源码与包声明。

协议层给的缓解全是**用户侧**的：`pi -e` 临时试用、project trust 闸门、版本 pin。没有签名、没有沙箱承诺、没有审核。机制层的进程内护栏在扩展系统内部（两阶段绑定、stale 保护、`tool_call`/`user_bash` fail-closed，见 [03-Patterns/3.3](../03-Patterns/3.3_safety_guards.md)）。

## 为什么这套协议重要（解释）

对照生态规模回看，协议的三个选择各自喂养了一种生态行为：

1. **npm 即分发**：零新基建——作者用现成的版本/CI/下载统计，目录（pi.dev）只是 npm 的聚合视图。
2. **pin + reconcile 分离**：团队可复现（pin），升级可预期（显式改 ref），这是"项目 settings 提交进仓库"能成立的前提。
3. **独立模块根**：包可以自由捆绑依赖甚至嵌套其他 pi 包，把生态包之间互操作的摩擦压到最低。

## 扩展包可以自带 changelog

包作者可在 `package.json` 声明 `pi.changelogPath`（默认读取包根 `CHANGELOG.md`，设 `""` 禁用）。对于加载了至少一个扩展的包，Pi 在**下一次全新启动**时比较"上次见到的版本"与 `package.json` 的 `version`，将新增条目展示在 **"Extension Updates"** 下（`collapseChangelog` 可折叠为每包一行；`/changelog` 不展示包 changelog）。这让包的升级说明跟着包走，而不是绑定 Pi 自身的发布说明。

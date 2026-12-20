# 08 附篇：把 Extension / Package 讲明白（例子驱动版）

## 换一种讲法：先看四个真实例子，再看结论

抽象定义很容易读完还是分不清「我这个目录算 extension 还是 package」。这篇不重复推导，直接用四个递进例子（单文件 → 本地多资源目录 → npm 包 1:N → SDK 内联函数）走一遍同一套加载管道。

结论以当前源码为准（全局研究基线与版本台账见 [`../README.md`](../README.md)）；理论收束见主篇 [`answer.md`](answer.md)。

![Extension vs Package：三层概念与两条 settings 解析路径](figures/extension-vs-package-matrix.svg)

## 三条核心判断

- **四个例子终点相同**：最终都汇入 `DefaultResourceLoader` 变成独立的 `Extension` 对象；差别只在“路径怎么被解析出来”。
- **同一本地目录，写进哪个键结果天差地别**：写进 `settings.packages` 会展开全部四类资源（`origin: "package"`，rank 4）；误写进 `settings.extensions` 只会扫单类扩展，且没有根入口时整目录都会被跳过。
- **如果两键同时写同一路径**：`packages` 先处理且 `addResource()` 先到先得，因此先按包语义展开，后续重复路径会被跳过。

> 下面是三层概念对照、四个完整示例、汇总流程图、身份证字段表、决策树、六个常见误解与源码索引。

---

## 深水区：四个例子、汇总图与决策树

## 0. 三个词，各指一层

| 词 | 它是什么 | 你能对它做什么 |
|---|---|---|
| **Extension（扩展）** | 运行时对象。pi 启动时真正执行的那段 TS/JS 模块或工厂函数 | 写它、`/reload` 它、在启动头里看它的名字 |
| **Package（包）** | 分发容器。npm 包 / git 仓库 / 本地目录 | `pi install` 它、`pi update` 它、`pi list` 它 |
| **Source（源）** | 配置里描述"去哪找资源"的一条记录 | 写进 settings 的 `packages` 或 `extensions` |

关键点：**pi 运行时里没有 "package" 这个对象。** 你永远拿不到一个"包实例"。包只活在两个地方——settings 里的一行配置，和磁盘上的一个目录。它做的事只有一件：**把资源弄到本地，然后告诉 loader "这些路径可以加载"**。

打个比方：package 是快递箱，extension 是箱子里的电器；source 是运单。运行的是电器，但你从运单才知道它从哪来、该不该更新。

## 1. 四个例子

四个例子的共同终点：`DefaultResourceLoader` 拿到一串路径或工厂，`loadExtensionsCached()` / `loadExtensionFromFactory()` 把它们实例化成 `Extension` 对象。区别只在"路径怎么来的"。

### 例 1：丢一个文件——只有 extension，没有 package

```bash
mkdir -p ~/.pi/agent/extensions
cat > ~/.pi/agent/extensions/snake.ts <<'EOF'
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
export default function (pi: ExtensionAPI) { /* ... */ }
EOF
```

磁盘：

```text
~/.pi/agent/extensions/
└── snake.ts
```

发生了什么（`addAutoDiscoveredResources` → `collectAutoExtensionEntries` → `addResource`）：

| 路径 | 类型 | metadata |
|---|---|---|
| `.../extensions/snake.ts` | extension | `{ source: "auto", scope: "user", origin: "top-level" }` |

运行时：`extensions[]` 里多一个 `Extension`。**全程没有 package。** 这就是 pi 的默认体验——不需要 `package.json`，不需要 manifest，不需要安装。

### 例 2：目录里放四类资源——一个"本地包"，但没走 npm

```bash
mkdir -p ~/.pi/agent/extensions/my-kit/{extensions,skills/go,prompts,themes}
```

磁盘：

```text
~/.pi/agent/extensions/my-kit/
├── extensions/
│   ├── a.ts
│   └── b.ts
├── skills/
│   └── go/SKILL.md
├── prompts/
│   └── review.md
└── themes/
    └── dark.json
```

**注意：因为它在 `~/.pi/agent/extensions/` 下，例 1 的自动发现会把它扫成 extension 吗？不会。** `collectAutoExtensionEntries()` 对子目录调用 `resolveExtensionEntries()`，只看子目录自身有没有 `index.ts`、`index.js` 或 `package.json` 的 `pi.extensions`——`my-kit/` 三者都没有，于是这个目录被**整个跳过**，里面的 skills / prompts / themes 也一个都看不见。

要让它作为四类资源包完整生效，必须写进 **`settings.packages`**（而不是 `settings.extensions`）：

```jsonc
// 正确写法：写进 packages（本地路径不需要安装，直接走包解析）
{ "packages": ["./extensions/my-kit"] }
```

它走 `resolvePackageSources()` → `resolveLocalExtensionSource()` → `collectPackageResources()`：

- 若 `my-kit/package.json` 的 `pi` 对象声明了至少一个资源数组字段（`hasManifestResourceFields(manifest)` 为真），则按 manifest 声明加载；
- 若没有 `package.json`，或 `pi` 对象仅含元数据（例如 `changelogPath`、gallery 的 `image`/`video`），则回落到约定目录扫描，把 `extensions/`、`skills/`、`prompts/`、`themes/` 四类资源全部展开；
- 展开出的所有资源都带 metadata：`{ source: "./extensions/my-kit", scope: "user", origin: "package" }`。

对比：如果你误把它写进 `settings.extensions`：

```jsonc
// 注意：这不会展开成 package！
{ "extensions": ["./extensions/my-kit"] }
```

`settings.extensions` 走的是 `resolveLocalEntries(entries, "extensions", ...)` → `collectFilesFromPaths()` → `collectResourceFiles(dir, "extensions")` → `collectAutoExtensionEntries(dir)`，**绝不会调用 `collectPackageResources()`**：

| 写法 | 走的分支 | 展开结果 | metadata |
|---|---|---|---|
| `packages: ["./extensions/my-kit"]` | `resolvePackageSources` → `resolveLocalExtensionSource` → `collectPackageResources` | 展开全部四类资源（`a.ts`、`b.ts`、`go/SKILL.md`、`review.md`、`dark.json`） | `{ source: "./extensions/my-kit", scope: "user", origin: "package" }`（rank 4） |
| `extensions: ["./extensions/my-kit"]` | `resolveLocalEntries` → `collectFilesFromPaths` → `collectAutoExtensionEntries` | **不展开 skills/prompts/themes**；且因 `my-kit/` 既无根 `index.ts` 也无 `pi.extensions`、子目录 `extensions/` 下也无 `index.ts`，连 `a.ts`/`b.ts` 都扫不到（写 `./extensions/my-kit/extensions` 才扫到两扩展） | `{ source: "local", scope: "user", origin: "top-level" }`（rank 2） |

优先级差异在同名冲突时生效：`resourcePrecedenceRank()` 给本地资源 rank 0–3，给 `origin: "package"` 固定 rank 4，给 `source: "builtin"` 固定 rank 5。**同名冲突时：本地 > 包 > 内置。**

### 例 3：npm 包——真正的 package，1 个包 N 个扩展

```bash
pi install npm:pi-mcp-adapter
```

`~/.pi/agent/settings.json` 多一行，磁盘多一个目录：

```jsonc
{ "packages": ["npm:pi-mcp-adapter"] }
```

```text
~/.pi/agent/npm/node_modules/pi-mcp-adapter/   <- 安装根目录
├── package.json          <- 里面可能有 pi 字段
├── extensions/
│   ├── index.ts          <- 扩展 1
│   └── panel.ts          <- 扩展 2
└── skills/
    └── setup/SKILL.md
```

发生了什么：`resolvePackageSources()` 解析出 `npm` 源 → 计算安装路径 `getNpmInstallPath()` → 不存在就安装到该路径 → `collectPackageResources()` 展开（若该包注册了 `/mcp`，`omitReplacedExtensions()` 还会自动让内置 `builtin:mcp` 退让）。

运行时结果：

- `extensions[]` 里多 **2 个** `Extension`（`index.ts`、`panel.ts` 各自独立）
- `skills[]` 里多 1 个 skill
- metadata 全部是 `{ source: "npm:pi-mcp-adapter", scope: "user", origin: "package" }`

**这就是 1:N 的现场**：装了一个包，加载了两个扩展。`pi list` 列出的是这一个包（`listConfiguredPackages()`），`/reload` 重载的是那两个扩展。

### 例 4：SDK 内联——连文件都没有

```ts
createAgentSession({
  extensionFactories: [
    (pi) => { pi.registerTool({ /* ... */ }); },
  ],
});
```

路径形如 `<inline:1>`（命名对象为 `<inline:name>`），`loadExtensionFactories()` 调用 `loadExtensionFromFactory()` 直接执行函数对象，`getSyntheticPathSource()` 给它生成 `sourceInfo: { source: "inline", scope: "temporary", origin: "top-level" }`。**没有文件、没有 package、没有 settings source，但照样是一个 Extension。** 这证明 extension 的本质是"向 `ExtensionAPI` 注册能力的运行时对象"，不是"一个文件"。

## 2. 把四个例子叠成一张图

```text
                 输入源                          解析层                        运行时层
  +-------------------------------+   +--------------------------+   +--------------------+
  | settings.packages             |   | resolvePackageSources    |   |                    |
  |   npm:foo@1.2.3  --install--> |-->|  (安装/更新/pin/装依赖)  |-->|  Extension 对象 xN |
  |   git:host/repo@v1 -clone-->  |   |  collectPackageResources |   |  Skill    xN       |
  |   ./local-dir                 |   |  (四类资源完整展开)      |   |  Prompt   xN       |
  +-------------------------------+   +--------------------------+   |  Theme    xN       |
  | settings.extensions/skills/.. |   | resolveLocalEntries      |-->|                    |
  |   ./file.ts / ./dir           |   |  (纯本地、仅收单类资源)  |   |  再交给             |
  +-------------------------------+   +--------------------------+   |  loadExtensionsCached
  | 自动发现                      |   | addAutoDiscoveredResources|-->|  loadExtensionFromFactory
  |   ~/.pi/agent/extensions/*    |   |                          |   |  loadSkills / ...  |
  |   .pi/extensions/*            |   |                          |   |                    |
  +-------------------------------+   +--------------------------+   |                    |
  | 内置扩展 builtin:<name>       |   | DefaultPackageManager    |-->|                    |
  |   mcp / codemode / tool-search|   |  .resolve (rank 5)       |   |                    |
  |   / llama.cpp                 |   |                          |   |                    |
  +-------------------------------+   +--------------------------+   |                    |
  | CLI -e / SDK factories        |   | resolveExtensionSources  |-->|                    |
  |   (builtin: 直收，其余走包解析)|   | / loadExtensionFactories |   |                    |
  +-------------------------------+   +--------------------------+   +--------------------+
```

三件事从这张图直接读出来：

1. **"package" 走 `resolvePackageSources()` → `collectPackageResources()`**（`settings.packages` 与 `-e` 非内置源）。只有这一条路能做远程安装与四类资源成套展开。
2. 各条入口最终汇成同一个 `ResolvedPaths`（再按 `resourcePrecedenceRank()` 排序去重），所以下游 loader 不需要关心包实例。
3. 运行时只看得到右侧那一列——**没有任何地方存着"package 对象"**。

## 3. 判据：给任何一条资源看它的身份证

`ResolvedResource`（`package-manager.ts`）与 `SourceInfo`（`source-info.ts`）的固定字段：

```ts
{ path: string, enabled: boolean, metadata: { source, scope, origin, baseDir?, changelogPath?, packageRoot? } }
```

| 场景 | `source` | `scope` | `origin` | 优先级 rank | 谁决定的 |
|---|---|---|---|---|---|
| `settings.extensions: ["./a.ts"]`（项目） | `local` | `project` | `top-level` | 0 | `resolveLocalEntries` |
| `.pi/extensions/my-ext.ts` | `auto` | `project` | `top-level` | 1 | `addAutoDiscoveredResources` |
| `settings.extensions: ["./a.ts"]`（用户） | `local` | `user` | `top-level` | 2 | `resolveLocalEntries` |
| `~/.pi/agent/extensions/snake.ts` | `auto` | `user` | `top-level` | 3 | `addAutoDiscoveredResources` |
| `settings.packages: ["./kit"]` | `./kit` | `user` / `project` | **`package`** | 4 | `resolvePackageSources` |
| `pi install npm:foo` | `npm:foo` | `user` / `project` | **`package`** | 4 | `resolvePackageSources` |
| `builtin:<name>`（如 `builtin:mcp`、`builtin:codemode`） | **`builtin`** | 解析期 `user` / `project`（`-e` 与加载后合成 `sourceInfo` 为 `temporary`） | `top-level` | 5 | `DefaultPackageManager.resolve` / `resolveExtensionSources` |
| `pi -e ./x.ts` | `cli` | `temporary` | `top-level` | CLI 列表优先合并 | `DefaultResourceLoader.reload` |
| SDK `extensionFactories`（`<inline:1>`） | `inline` | `temporary` | `top-level` | 内联追加 | `loadExtensionFactories` / `getSyntheticPathSource` |

**判断"它是不是 package 资源"的唯一字段就是 `origin: "package"`；判断"它是不是官方内置扩展"看 `source: "builtin"`（路径前缀 `builtin:`）。** 单看文件名或是不是 `.ts` 都判断不出来。

## 4. 最容易混的一个 case：同一个目录，两种声明

```jsonc
{
  "packages": ["./my-kit"],
  "extensions": ["./my-kit"]   // 同一路径又写一遍
}
```

`DefaultPackageManager.resolve()` 里 **`packages` 先处理**，之后才处理 `extensions`。而 `addResource()` 是 `if (!map.has(path))`——先到先得（最终 `toResolvedPaths()` 再按 `resourcePrecedenceRank()` 排序并按 `getResourcePathKey()` 去重）。

结果：`./my-kit` 先按 **package** 语义展开（四类资源都有，`origin: "package"`），随后 `resolveLocalEntries()` 扫到的任何已存在同路径扩展会被 `addResource()` 跳过。

如果只写 `extensions: ["./my-kit"]` 呢？它**根本不走 `collectPackageResources()`**，而是走 `resolveLocalEntries()` → `collectFilesFromPaths()` → `collectResourceFiles(dir, "extensions")` → `collectAutoExtensionEntries(dir)`——**只收 extension**，`my-kit/` 里的 skills / prompts / themes 完全不会被加载；若 `my-kit/` 下没有根 `index.ts` 或 `package.json` `pi.extensions`，甚至连 `extensions/*.ts` 都不会被扫到。

**同一个目录，写进哪个键，解析分支和加载结果完全不同**：多类资源本地包必须写进 `packages`，单类本地扩展路径才写进 `extensions`。

## 5. 决策树：我该用哪个

```text
我要分享/安装的东西……
├─ 就是一段本地代码，只我自己用
│    -> 文件丢进 ~/.pi/agent/extensions/ 或 .pi/extensions/     （例 1）
│
├─ 是多文件 + 需要 npm 依赖，但只我自己用
│    -> ~/.pi/agent/extensions/my-ext/ 放 index.ts + package.json（自动发现认 index.ts）
│
├─ 除代码外还有 skills / prompts / themes，要成套
│    ├─ 不需要发到远程
│    │    -> settings.packages 写本地目录 ./my-kit             （例 2）
│    └─ 要给别人用
│         -> 加 package.json 的 pi 字段 + pi-package keyword，
│           然后 pi install npm:... 或 git:...                 （例 3）
│
├─ 只想临时试一下（含单个文件、本地包、远程包或内置扩展）
│    -> pi -e npm:foo / pi -e ./foo.ts / pi -e builtin:mcp     （scope=temporary）
│
└─ 是程序化构造（SDK / 测试）
     -> extensionFactories: [...]                              （例 4）
```

## 6. 六个常见误解

| 误解 | 事实 | 证据（源码符号） |
|---|---|---|
| package 是 extension 的别名 | 1 个包可含 0..N 个扩展；纯 skill 包不含任何扩展 | `collectPackageResources` |
| settings 里 `packages` 和 `extensions` 是同一列表 | 前者走 `resolvePackageSources`（远程安装 + 四类资源包展开）；后者走 `resolveLocalEntries`（纯本地、只收 extension） | `DefaultPackageManager.resolve`、`resolveLocalEntries` |
| 把目录写进 `extensions` 就能像 package 一样展开四类资源 | 错：`extensions` 只调用 `collectAutoExtensionEntries`，绝不调用 `collectPackageResources`，不会展开 skills/prompts/themes | `collectFilesFromPaths`、`collectResourceFiles` |
| `package.json` 里写了任何 `pi` 字段就会关闭约定目录扫描 | 错：仅当 `hasManifestResourceFields(manifest)` 为真（声明了资源数组字段）时才接管；仅含 `changelogPath`/预览元数据仍扫约定目录 | `hasManifestResourceFields`、`collectPackageResources` |
| `pi install` 装的是扩展 | 装的是包；`pi list` 列包，`/reload` 重载扩展 | `listConfiguredPackages` |
| `-e` 只能传本地文件 | `-e npm:@foo/bar`、`-e ./kit`、`-e builtin:mcp` 均受支持；非内置源走完整包解析，`scope` 为 `temporary` | `resolveExtensionSources`、`DefaultResourceLoader.reload` |

## 7. 为什么非得分两层

不是命名冗余，是三个约束逼出来的：

1. **资源种类多于可执行代码。** skill 是 `SKILL.md`、theme 是 `.json`，它们没有 `ExtensionAPI`，装不进 extension 概念里，但同样需要成套分发。package 是唯一能同时装四类的东西。
2. **只有远程源需要生命周期。** 本地 `.ts` 不需要 install / update / pin。这些机制必须有一个明确的作用域，`packages` 就是这个作用域。
3. **来源信息必须可追溯。** 你装了两个包，都提供了叫 `search` 的 tool，pi 得能告诉你是谁跟谁冲突。`origin` + `source`（包括 `builtin`、`package`、`local`、`auto`、`cli`、`inline`）承担这件事，也是 `pi config` 能按来源展示和开关资源的基础。

## 8. 源码索引

- `packages/coding-agent/src/core/package-manager.ts`
  - 类型与优先级：`PathMetadata`、`ResolvedResource`、`PackageManager`、`resourcePrecedenceRank`
  - 入口与包解析：`DefaultPackageManager.resolve`、`resolveExtensionSources`、`listConfiguredPackages`、`resolvePackageSources`、`resolveLocalExtensionSource`、`getNpmInstallPath`、`getGitInstallPath`、`collectPackageResources`、`hasManifestResourceFields`
  - 本地与自动发现：`resolveLocalEntries`、`addAutoDiscoveredResources`、`collectFilesFromPaths`、`collectResourceFiles`、`collectAutoExtensionEntries`、`resolveExtensionEntries`、`addResource`
- `packages/coding-agent/src/core/resource-loader.ts`（`DefaultResourceLoader.reload`、`loadExtensionPaths`、`loadFinalExtensionSet`、`loadExtensionFactories`、`omitReplacedExtensions`、`detectExtensionConflicts`）
- `packages/coding-agent/src/core/source-info.ts`（`SourceInfo`、`BUILTIN_PATH_PREFIX`、`getSyntheticPathSource`、`createSourceInfo`）
- `packages/coding-agent/src/core/pi-manifest.ts`（`PiManifest`、`readPiManifest`）
- `packages/coding-agent/src/core/settings-schema.ts`、`packages/coding-agent/src/core/settings-manager.ts`（`PackageSource`、`Settings`）
- `packages/coding-agent/src/extensions/index.ts`（内置扩展定义）
- `packages/coding-agent/docs/packages.md`、`packages/coding-agent/docs/extensions.md`、`packages/coding-agent/docs/settings.md`

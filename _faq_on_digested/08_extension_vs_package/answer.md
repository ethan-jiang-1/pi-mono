# 08 — Extension vs Package

## 先说最容易踩的两个坑

很多写 pi 扩展或装包的人会被两篇并列文档（`extensions.md`、`packages.md`）和 `settings.json` 里两个并列的键（`extensions`、`packages`）绕晕：**把一个含 `extensions/`、`skills/`、`prompts/`、`themes/` 的本地目录写进 `settings.extensions`，结果 skills/prompts/themes 全没加载，甚至连扩展文件本身都扫不到。**

原因只有一条：**pi 运行时里根本没有 package 对象**；`settings.packages` 与 `settings.extensions` 走的是两条完全不同的解析函数。结论以当前源码为准（全局研究基线与版本台账见 [`../README.md`](../README.md)）；**想直接看例子走一遍就跳转 [`examples.md`](examples.md)**。

![Extension vs Package：三层概念与两条 settings 解析路径](figures/extension-vs-package-matrix.svg)

## 四个核心判断

- **三个词各指一层**：**Extension** 是运行时唯一执行的可执行模块/工厂对象；**Package** 是分发容器（0..N 个 extension + skills/prompts/themes）；**Source** 是配置里指向资源的声明记录。
- **两键绝不互通**：只有进入 `resolvePackageSources()` 的源（`settings.packages` 与 CLI `-e` 非内置源）才会调用 `collectPackageResources()` 展开四类资源；`settings.extensions` 走 `resolveLocalEntries()`，绝不展开其余三类资源。
- **唯一身份证是 `origin` 与 `source`**：`origin: "package"` 才是包资源（rank 4，低于本地 rank 0–3、高于内置 rank 5）；`source: "builtin"` 是内置扩展；仅含 `changelogPath`/gallery 预览字段的 `pi` 对象仍回落到约定目录扫描。
- **普通 npm 库包 ≠ Pi Package**：如 `@earendil-works/pi-env` 没有 `pi` 字段与约定目录，走普通模块 `import`，对 `DefaultPackageManager` 不可见。

> 下面是完整对照表、源码级四轮解析判据、四条具体 trace、常见误解纠正与官方特例说明。

---

## 深水区：对照表、源码判据与具体 trace

## 三个词各指一层

- **Extension**：运行时对象。pi 启动时真正执行的那段 TS/JS 工厂模块。
- **Package**：分发容器。npm 包 / git 仓库 / 本地目录。
- **Source**：配置里"去哪找资源"的一条记录。

关键：**pi 运行时里没有 package 对象。** 包只活在 settings 的一行声明和磁盘的一个目录里；它只做两件事——把资源弄到本地，然后告诉 loader 哪些路径可以加载。下游只看路径与元数据，不看包实例。

## 一句话

**Extension 是运行时单位（一段可执行模块或工厂函数），Package 是分发单位（一个可以从 npm/git 拉下来或本地声明的资源包）。** 两者不是同一层的两个名字，而是"被加载的东西"和"装着它的盒子"。一个 package 里有 **0..N 个 extension**，外加 skills / prompts / themes。

所以文档并没有重复：`extensions.md` 讲怎么写扩展代码，`packages.md` 讲怎么把代码（和其他资源）打包发出去、装进来。

## 对照表

| | Extension | Pi Package |
|---|---|---|
| 本质 | 一个导出了 default factory 的 `.ts`/`.js` 模块，或内联/内置工厂函数 | 一个 npm 包 / git 仓库 / 本地目录 |
| 入口约定 | `export default function (pi: ExtensionAPI)` | `package.json` 的 `pi` 资源字段，或约定的 `extensions/ skills/ prompts/ themes/` 目录 |
| 内容 | 只有代码：tools、commands、events、UI、providers、MCP 声明 | extension 代码 + skills + prompt templates + themes 的集合 |
| 数量关系 | 组成 package 的元素之一 | 可含多个 extension，也可 0 个（纯 skill 包合法） |
| 从哪来 | `~/.pi/agent/extensions/`、`.pi/extensions/`、`settings.extensions`、CLI `-e`、内置 `builtin:<name>`、SDK `extensionFactories` | `pi install npm:...` / `git:...` / 本地目录；`settings.packages`；CLI `-e`（远程源或本地包目录） |
| 生命周期 | 加载 / 执行 / `/reload` 重载 | 还有 install / remove / update、pin ref、npm install deps、资源过滤、changelog 提示 |
| 元数据 | `sourceInfo: { path, source, scope, origin, baseDir? }` | 同上，但 `origin: "package"` |
| 优先级 | 本地 `origin: "top-level"`，rank 0–3；内置 `source: "builtin"`，rank 5（最低） | `origin: "package"`，rank 4（低于本地资源、高于内置扩展） |
| 信任门控 | 项目本地 `.pi/extensions` 需 project trusted | 项目本地 `.pi/settings.json` 中的 package 需 project trusted（安装与加载均受控） |

## 源码级判据：一个 source 到底是 extension 还是 package？

`DefaultPackageManager.resolve()`（位于 `packages/coding-agent/src/core/package-manager.ts`）按四轮收集资源：

1. **`settings.packages`** → `dedupePackages()` → `resolvePackageSources()`：
   - 远程 `npm:` / `git:` 源：按需安装或拉取，再调用 `collectPackageResources()` 展开四类资源。
   - 本地路径源：进入 `resolveLocalExtensionSource()`：
     ```ts
     if (stats.isFile())      → addResource(accumulator.extensions, resolved, metadata, true) // 单个 extension
     if (stats.isDirectory()) → collectPackageResources(resolved, accumulator, filter, metadata)
                                若返回 false（既无资源 manifest 也无约定目录）→ 退化成单个 extension 路径
     ```
2. **`settings.extensions / skills / prompts / themes`** → `resolveLocalEntries(entries, resourceType, ...)`：
   - **绝不调用 `resolveLocalExtensionSource()` 或 `collectPackageResources()`**。
   - 它调用 `collectFilesFromPaths(resolvedPlain, resourceType)`，遇到目录则调用 `collectResourceFiles(dir, resourceType)`：
     - 对 `extensions`：走 `collectAutoExtensionEntries(dir)`，**只收集 extension**（先看目录自身的 `package.json` `pi.extensions` 或 `index.ts`/`index.js`，否则扫一级 `.ts`/`.js` 文件和带入口的子目录）。该目录下的 `skills/`、`prompts/`、`themes/` 或 manifest 中的非 extension 字段**一律不会展开**。
     - 对 `skills` / `prompts` / `themes`：同样各自只收集本类资源。
3. **自动发现** → `addAutoDiscoveredResources()`：扫描 `.pi/{extensions,skills,prompts,themes}`（受项目信任门控）、`~/.pi/agent/{extensions,skills,prompts,themes}`，以及 `.agents/skills` 与 `~/.agents/skills`。
4. **内置扩展** → 遍历 `builtinExtensions`（`builtin:llama.cpp`、`builtin:codemode`、`builtin:tool-search`、`builtin:mcp`），以 `{ source: "builtin", scope: "user" | "project", origin: "top-level" }` 登记，受 `settings.extensions` 中的 `-builtin:<name>` / `+builtin:<name>` 覆盖模式控制开关。

再看 `collectPackageResources()` 对 `package.json` 中 `pi` 字段的判定：

```ts
// 仅当 pi 对象显式声明了至少一个资源数组字段（extensions/skills/prompts/themes）时，
// 才视为显式资源 manifest；只含元数据（如 changelogPath、gallery 的 image/video）的 pi 对象
// 仍回落到约定目录自动发现。
function hasManifestResourceFields(manifest: PiManifest): boolean {
	return RESOURCE_TYPES.some((resourceType) => manifest[resourceType] !== undefined);
}
```

于是规则可以精确表述为：

- 只有进入 **`resolvePackageSources()`** 的源（`settings.packages`，以及 CLI `-e` 经 `resolveExtensionSources()` 转发的非 `builtin:` 源）才会走包解析逻辑：
  - 源是**文件** → 就是一个 extension，不可能是 package。
  - 源是**目录** → 调用 `collectPackageResources()`：若 `manifest && hasManifestResourceFields(manifest)` 为真，严格按 manifest 声明的四类字段收集（哪怕字段是空数组 `[]`，此时它仍是合法但不贡献该类资源的 package，且不会再去扫约定目录）；若 `package.json` 没有 `pi` 字段或 `pi` 里只有元数据（如 `changelogPath`、`image`、`video`），则回落检查是否存在 `extensions/`、`skills/`、`prompts/`、`themes/` 约定目录；四者全无才返回 `false` 并退化成单个 extension 路径。
- 进入 **`settings.extensions`** 的源走 `resolveLocalEntries(..., "extensions", ...)`：**只解析本地路径，且只产出 extension**，不会触发 package 级四类资源展开，也不会安装远程依赖。

## 具体 trace

### A. 写进 `extensions` 的目录，不会被当成 package 展开

```json
{ "extensions": ["./my-kit"] }
```

这条配置走 `resolveLocalEntries(entries, "extensions", ...)` → `collectFilesFromPaths()` → `collectResourceFiles(dir, "extensions")` → `collectAutoExtensionEntries(dir)`，**不会经过 `collectPackageResources()`**：

- 如果 `my-kit/package.json` 里同时写了 `pi.extensions` 与 `pi.skills` / `pi.prompts` / `pi.themes`：`resolveExtensionEntries()` 只读取 `manifest.extensions`，其余三类资源**全部被忽略**。
- 如果 `my-kit/` 没有 `package.json` 也没有根 `index.ts`/`index.js`，只是按包约定放了 `extensions/a.ts`、`skills/go/SKILL.md`、`prompts/review.md`、`themes/dark.json`：`collectAutoExtensionEntries(my-kit)` 检查子目录 `extensions/` 时要求子目录自身有 `index.ts`/`index.js` 或 `pi.extensions`，结果**连 `extensions/a.ts` 都扫不到**；只有写 `"extensions": ["./my-kit/extensions"]` 才能扫出 `a.ts`，且 `skills/`、`prompts/`、`themes/` 依然不会加载。

要把一个含多类资源的本地目录按包规则完整展开，必须写进 **`settings.packages`**（或通过 CLI `-e ./my-kit` 临时加载）。

### B. 写进 `packages` 的本地文件，退化成 extension

```json
{ "packages": ["./foo.ts"] }
```

走 `resolvePackageSources()` → `resolveLocalExtensionSource()` 的 `stats.isFile()` 分支 → 只产生一个 extension（metadata 仍标记 `origin: "package"`、`source: "./foo.ts"`）。`packages` 既承担远程源的安装/更新/pin/依赖管理，也承担本地目录的四类资源包展开；`extensions` 则只负责本地 extension 路径解析与覆盖过滤（`!`、`+`、`-`，含 `-builtin:<name>`）。

### C. `pi -e npm:@foo/bar`、`pi -e ./my-kit` 与 `pi -e builtin:mcp`

CLI 的 `--extension` / `-e` 参数在 `DefaultResourceLoader.reload()` 中调用 `packageManager.resolveExtensionSources(sources, { temporary: true })`：

- 以 `builtin:` 开头的项直接作为内置扩展加入（`source: "builtin"`、`scope: "temporary"`）。
- 其余所有项（本地文件、本地包目录、`npm:`、`git:`）全部转发给 `resolvePackageSources()`，远程源缓存到 `~/.pi/agent/tmp/extensions/`，对本次运行以 `scope: "temporary"` 生效。

名字叫 `--extension`，底层行为却支持完整 package 源（包括四类资源展开）。

### D. 一个 package 里的多个 extension

```json
{ "pi": { "extensions": ["./extensions/a.ts", "./extensions/b.ts"] } }
```

两个文件各自被 `loadExtensionsCached()` 加载成两个独立 `Extension` 对象，各自有独立的 tools / commands / flags 注册表。重名 tool 或 flag 不合并，`DefaultResourceLoader.detectExtensionConflicts()` 把它们记成诊断，先加载的赢（重名 command 则保留全部并自动追加 `:1`、`:2` 后缀）。这也是为什么冲突检测和 `/reload` 语义都是按 extension 而非按 package 计算的。

## 为什么必须分成两个概念

因为三件事各自独立变化：

1. **代码形态**与**分发形态**松耦合。同一个 extension 可以从 `~/.pi/agent/extensions/foo.ts` 直接加载，也可以被 npm 包分发；调用方看到的运行时对象完全一样。
2. **资源种类**比代码多。skills、prompt templates、themes 都不是可执行模块（skill 是 `SKILL.md`，theme 是 `.json`），它们没有 `ExtensionAPI`，但同样需要"打包分享"。如果只有 extension 概念，这些资源就没法成套分发。
3. **安装生命周期**只对远程源成立。本地 `.ts` 不需要 install / update / dedupe / pin；npm / git 需要。用 `packages` 键承载这部分，才能让 `pi update --extensions`、`autoload: false` 增量过滤、资源过滤对象这些机制有明确作用域。

反过来说：把所有东西都叫 package 也不行——`~/.pi/agent/extensions/snake.ts` 这种"就是丢一个文件进去"的用法是 pi 的默认体验，给它套上 package manifest 是多余的仪式。

## 常见误解纠正

- **"package 就是 extension 的别名"**：package 是容器，extension 是内容；纯 skills 包不含任何 extension 也完全合法。
- **"把目录写进 `settings.extensions` 会按 package 规则把四类资源全展开"**：错。`settings.extensions` 走 `resolveLocalEntries(..., "extensions", ...)` → `collectAutoExtensionEntries()`，绝不调用 `collectPackageResources()`，也绝不展开 skills / prompts / themes；多类资源目录必须放进 `settings.packages`（或 `-e`）。
- **"只要 `package.json` 里写了 `pi` 对象，约定目录自动发现就失效"**：错。`collectPackageResources()` 用 `hasManifestResourceFields(manifest)` 判断——只有 `pi` 对象声明了至少一个资源数组字段时才接管资源列表；仅含 `changelogPath` 或 gallery 预览字段（`image`/`video`）时仍回落到约定目录扫描。
- **"一个 package 就是一个 extension"**：1:N 关系，`collectPackageResources()` 的 manifest 或约定目录分支可以展开出多个独立 `Extension`。
- **"`pi install` 装的是 extension"**：装的是 package；它可能一个 extension 都没有。
- **"`-e` 只能传本地文件"**：`-e npm:@foo/bar`、`-e ./my-kit`、`-e builtin:mcp` 都是官方支持的用法，非内置源走的是 `resolveExtensionSources()` → `resolvePackageSources()`，只是 `scope` 为 `temporary`。

## 三层模型下的两类官方特例：内置扩展与官方库包

在 Extension / Package / Source 三层模型之外，仓库中存在两类容易混淆的官方组件形态：

1. **官方内置扩展（`builtin:<name>`）**：`packages/coding-agent/src/extensions/index.ts` 注册了 4 个随 CLI 附带的内置扩展——`builtin:llama.cpp`、`builtin:codemode`、`builtin:tool-search`、`builtin:mcp`。其中后三者标记为 `replaceable: true`：当第三方扩展（例如 `pi-mcp-adapter`）注册了同名工具、命令或 flag（如 `/mcp`）时，`omitReplacedExtensions()` 会跳过该内置扩展并发出提示。内置扩展在 `resourcePrecedenceRank()` 中排 rank 5（低于所有本地资源和 package 资源），可通过 `--no-extensions` 关闭、通过 `settings.extensions` 中的 `-builtin:<name>` / `+builtin:<name>` 控制、或通过 `-e builtin:<name>` 显式加载。与此同时，`@earendil-works/pi-mcp`（`packages/mcp`）与 `@earendil-works/pi-codemode`（`packages/codemode`）本身是独立 npm 库包，由内置扩展在代码层 `import` 消费——即"底层能力库 + 内置扩展薄壳"两层拆分。
2. **纯官方库包（非 Pi Package）**：以 `@earendil-works/pi-env`（`packages/env`）为例，它是 monorepo 内的正式 npm 库包（依赖 `@earendil-works/chord` 与 `@earendil-works/pi-durable`，并被 `apps/p2` 与 `apps/roam` 两个官方应用直接作为 `dependencies` 消费），但**不是 Pi Package**：它的 `package.json` 没有 `pi` 字段，也没有 `extensions/`/`skills/`/`prompts/`/`themes/` 约定目录，不进 `settings.packages`，也不能通过 `pi install` 当扩展包装载。这正好构成对照样本：**普通 npm 库依赖**（走模块 `import`，对 `DefaultPackageManager` 完全不可见）vs **Pi Package**（走资源解析、`origin: "package"` 与包安装生命周期），进一步印证了"仅有普通 `package.json` 不足以成为 Pi Package"的判据。

## 引用

- `packages/coding-agent/src/core/package-manager.ts`（`DefaultPackageManager.resolve`、`resolveExtensionSources`、`listConfiguredPackages`、`resolvePackageSources`、`resolveLocalExtensionSource`、`collectPackageResources`、`hasManifestResourceFields`、`resolveLocalEntries`、`addAutoDiscoveredResources`、`collectFilesFromPaths`、`collectResourceFiles`、`collectAutoExtensionEntries`、`resolveExtensionEntries`、`resourcePrecedenceRank`）
- `packages/coding-agent/src/core/resource-loader.ts`（`DefaultResourceLoader.reload`、`loadExtensionPaths`、`loadFinalExtensionSet`、`loadExtensionFactories`、`omitReplacedExtensions`、`detectExtensionConflicts`）
- `packages/coding-agent/src/core/pi-manifest.ts`（`PiManifest`、`readPiManifest`）
- `packages/coding-agent/src/core/source-info.ts`（`BUILTIN_PATH_PREFIX`、`getSyntheticPathSource`、`createSourceInfo`）
- `packages/coding-agent/src/core/settings-schema.ts`、`packages/coding-agent/src/core/settings-manager.ts`（`PackageSource`、`Settings`）
- `packages/coding-agent/src/extensions/index.ts`（内置扩展清单）
- `apps/p2/package.json`、`apps/roam/package.json`（`@earendil-works/pi-env` 消费方）
- `packages/coding-agent/docs/packages.md`、`packages/coding-agent/docs/extensions.md`、`packages/coding-agent/docs/settings.md`
- 相关：[`07_pi_usage_scenarios/05_package_ecosystem.md`](../07_pi_usage_scenarios/05_package_ecosystem.md)、[`06_pi_vs_dsh/03_mechanism_table.md`](../06_pi_vs_dsh/03_mechanism_table.md)

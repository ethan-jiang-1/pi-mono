# chord：应用组合运行时（v2，唯一运行时）

> **v1.5.1 起本页只有一个主角**：`@earendil-works/chord` 的根 export 就是 **chord v2**。v1（cell/cluster/connection 那套 API）在同一 release 内两步走——先整体移到 `@earendil-works/chord/old`，随即连 `src/old`/`test/old`/`docs/old` 一起删除；仍跑 v1 的 app 只能 pin `@earendil-works/chord@1.5.0`（npm 上 v1 的最后一版）。**没有迁移路径**。
>
> 因此：旧版本页写的"现役 v1"（协议 4、placement `hostNamed`/`hostFamily`、async get、cell/linger、`PROTOCOL_VERSION = 4`）描述的是**已删除的代码**，全部作废；chord-v2.md（已删除）的"双运行时并存"分界同样作废，其"三份文档并读"与模块地图已并入本页。变更史：[_change_log/0012](../_change_log/0012-v1.5.0-to-v1.5.1.md)（v2 转正 + slices 9–13）、[0014](../_change_log/0014-v1.5.2-to-v1.6.0.md)（slice 14：named queries/admission）、[0015](../_change_log/0015-v1.6.0-to-v1.6.1.md)（tagged-union 扫荡）、[0016](../_change_log/0016-v1.6.1-to-v1.7.0.md)（slice 15：grantable/flags，协议 v2）、[0017](../_change_log/0017-v1.7.0-to-v1.8.0.md)（ticks/协议 v4、cached tables、ordered members、`defineDocument`）。
>
> **本基线（v1.10.0）相对 v1.8.0 的三轮变化**（详见 [_change_log/0018–0020](../_change_log/0018-v1.8.0-to-v1.9.0.md)）：
>
> - **v1.9.0**：插件改为**仓库里的文件夹**——根 `package.json` 的 `chord.plugins` 列出插件，插件按它在根里的路径命名（`notes`、`acme-suite/polls`），不再有 per-plugin `package.json`；`installPlugin(source, root, kinds, context, options?)` 的 kinds 变必填；构建会复制插件根里被相对路径 import 的文件并记录；受限名（host kinds、object types、tables、documents、jobs、registries、messages namespaces）只允许 `[a-z0-9@/._-]`。**link 协议到 5**（v4 host 在 `hello` 被拒）。引用消失后保留最后状态供同步读。store 类型加**品牌**（`Brand<B, N>`、`str<T>()`/`int<T>()`/`num<T>()`）。worker 的 `runs` 从 digest 集合变成 `{ digest, dir }`。`clearStaleLock` 删除；`processLock` 在 AIX/SunOS 抛错。新增 `BuildMemo`、facet 的 `tops`/`links`、hold 的 `follow` 集、`processLockState`。
> - **v1.9.1**：页面 base bundle 改 **ES module**（`pageScripts` 写 `<script type="module">`，`PageAssets` 增 `preload`；动态 `import(x)` 与解析失败的字面 `import()` 变成构建错误）；新增 lazy page modules（`/_chord/web/lazy/`）。
> - **v1.10.0**：构建**拒绝 host package 的另一路径**（`react-dom/client` 之于 `react-dom`），因为打包后是第二份副本、自带 React context；新增 `AppApi.files`（应用 API 发布的文件）。
>
> **依赖关系（硬事实）**：chord 依赖 **`@earendil-works/pi-schema` + `@earendil-works/pi-telemetry`**（均 pin `1.10.0`）；**optional peer** 三个——`esbuild ^0.28.2`（`/plugins`、`/surfaces`、`/workers`）、`ws ^8.21.0`（`/http`、`/tui/launcher`）、`react ^19.3.0`（`/react`），只在对应子路径按需 import（`/app` 用到除 react 外全部）。peer 从精确版本改 ranges 是 1.6.0 的修复（#12008）。消费者五个：`packages/durable`、`packages/env`、`apps/p2`、`apps/p3`、`apps/p4`（均 pin `1.8.0`）；**`packages/coding-agent` 不依赖 chord**。

## 它解决什么问题

应用由若干 **objects** 组成，object 活在多个进程里（server、workers、浏览器 tab），并且在其插件被 **reload** 时持续运行。chord 负责"对象怎么被找到、状态怎么同步、代码怎么热替换、谁能调用"，不负责 UI、业务与持久化。

## 核心模型（权威文本：`docs/design.md`，5,022 行，31 章）

- **object type = contract**：名字、选择实例的 params、宿主 host、成员（state 与 methods）、版本；契约是运行期 JSON Schema 值，用 `@earendil-works/pi-schema` 的 builders 写（§5）。
- **facet**：插件对一个 host 的声明——它 serve 哪些类型、对 registries 贡献什么。factory 只声明，Chord 负责激活（§16）。
- **reference**：所有人拿到的都是 reference 而非对象；`get` resolve 后即 live 且已 hydrate，本地与跨 link 同形，并维持对象存活（§7）。1.7.0 起 `self.follow(over, attach)` 让成员跟随一个会变化的源：源被替换时只换一次、不失败，源失败报 `follow_failed`。
- **documents**（§9；基线 v1.8.0 起声明函数是 `defineDocument`，原 `defineState`/`StateDefinition` 已改名，读取是 `self.document(definition)`；契约上的 `state` 成员名、`ref.state`、job 的 `ctx.state` 都**没改名**）／**derives**（§12）／**natives**（§13）／**routines**（§14）／**jobs**（§15，可持久化、活得比发起它的调用久）／**registries**（§17）。
- **principal**：每个调用都有；link 盖章、应用定型，对象按 principal key 分实例保存（§4）。chord 不发明 principal，由应用注入。
- **reload/rollout**（§21）：插件代码在运行中的 app 里换装，**按 host 逐个 rollout**。1.5.1 起语义是"reload 重启变更插件的每个活对象"（旧的纯 in-place swap 已删）：旧 work 在旧 attempt 上跑完（有 `reloadDrainTimeout`，默认 5 s，超时切 `released` 并报 `drain_timeout`），新调用在新代码上等；`RolloutHost` 在 1.6.1 是 tagged union（`{ kind: "reloaded"|"stopped"|"failed", ... }`）。
- **admission**（slice 14，1.6.0）：contract 可声明 `admission: schema`；`host.serve`/`host.route`/`createWorkers` 的 `admit(params, principal, self)` 在解析/转发**之前**做每 principal+address 一次的决定——被拒的 caller 不会启动 worker（拒绝为 `forbidden`）。1.7.0 起拒绝可带给人看的信息：`deny(reason, message?)` 把 `MessageData` 放进 `forbidden` 的 `details.message`。

## 能力面（slice 9–15 + ERNDL 线，1.5.1–1.8.0 落地；v1.9.0–v1.10.0 的变化见页首）

| 面 | 内容 | 入口 |
|---|---|---|
| telemetry | `CHORD_TELEMETRY_SCHEMA`、host adapter、`chord.call`/`chord.method`/`chord.commit` 等 span 面；page/worker 在内存记录、批量上送 server 的 `ingest`（页面批次严格校验、上限 1,200 spans/分钟、盖 `chord.host: browser`）；SQLite store 微秒时间戳（store v2 就地迁移） | `./telemetry-sqlite`、`./telemetry-sqlite/node`、`./telemetry-ingest` |
| HTTP | Web 标准 fetch handler、默认拒绝（无 principal 且非 `public: true` → 401）、CSP nonce、签 cookies、links endpoint 心跳 | `./http` |
| workers | 按 host kind 地址 fork worker，按需启动/空闲停止；base 用 esbuild 打进私有临时目录再 fork（源码中途编辑不影响已起的 worker）；1.6.0 起要求 `store` | `./workers`、`./workers/child` |
| plugins | esbuild 构建 + `vm.Script` 求值 + mapStack + 按 host 成批 rollout；版本化 API import 检查、`<name>.<kind>.<ext>` 文件、git/npm `installPlugin`、`testPlugin`；1.7.0 起 `Plugins.apply(steps, context)` 串行化 apply（上一次结束才开始下一次） | `./plugins`、`./plugins/runtime` |
| app kit | `startServer`（数据目录布局、sessions、owner link/token/设备配对、0700/0600、`Files`、`exportData`/`importData`）、`startWorker`、可选 facet `defineUsers`/`inviteFacet`/`ephemeralLoginFacet`（§25） | `./app`、`./app/files` |
| surfaces | `webSurface`/`tuiSurface`（内容哈希 base bundle + 插件 facet 自注册脚本）；`startPage` 连接循环与插件就地换装；`startTerminal` 在**沙箱子进程**跑 app 的终端代码（Node permission model，无 fs/网络/SQLite；`requireSandboxNode`）；主题与 i18n 的 client 侧 | `./surfaces`、`./web`、`./react`、`./tui`、`./tui/launcher` |
| 查询 | live queries（`self.query`，commit 步内重跑、只发 diff，按索引跳过不可能受影响的 read）；named queries（slice 14：contract 声明 `queries()`，owner 用 `self.queries` 实现）；`self.list`（固定书签分页、`more` 增量）；column sets（跨插件 `exists`/join） | 根 export（store 面） |
| sync（experimental） | store outbox → remote slots：`uploadSession`/`pullSession`/`foldSession`/`FlushScheduler`；`diverged`/`behind`/`remote_empty`（1.6.1 起 writer epochs 已删除）；1.7.0 加 `flushFile`，1.8.0 加 `flushDir` 且 `FileSystemSyncRemote` 不再自建缺失的 root（报 `not_found`） | `./sync` |
| 授权（slice 15 → ticks） | 1.7.0 的 `grantable(member)`/`flags` 在 1.8.0 被 **ticks** 取代：`remote(name, { …, ticks: { write: { label?, gives: ["add", "edit"] }, export: {} } })`，`allow({ granted })` 只收 tick 名；`evolve` 的 `addTick`/`removeTick`/`renameTick`/`changeTick`/`splitTick`；`CurrentTicks`/`tickMapping`/`ticksOf`。link 协议 1.6.1=1 → 1.7.0=2（grantable）→ 1.8.0=4（同轮先到 3 的 follows，再被 ticks 推到 4），旧 host 在 `hello` 即被拒 | 根 export |
| cached tables | `self.cache(table, { columns?, indexes?, ordered?, where?, map?, schema?, intern? })` 在 owner factory 里把行留在内存，每次 adopted commit 后同步、同步读；`tx.check((read) => …)` 在提交步前读缓存；`cached(cachedFacts({...}))` 成员；`cache.subscribe` 与 `self.subscribeCommit`；`cache.rows()` | 根 export |
| ordered members | `ordered(Row, { key, order?, direction? })` 声明 `local` 契约里的有序行；`self.ordered` 三种形态（固定源 / 可写源 / `{ project }` 的可写源）；list 按窗口读，`WholeList<T>` 是整表读取 | 根 export |
| facade | `local` 对象的 `queries` 成员再暴露一个 reference 的 named queries（子集、同参数 schema、跨 owner/facade 的重启） | 根 export |
| base changes / apply | `Plugins.changedBase(context)` 给出与运行中 base 不同的文件；`applyChanges` 返回 `AppliedChanges`（含 `restartNeeded`）；`PluginsState.base` 是文件列表；`WebScripts`/`TuiScripts` v2 的 `scripts: { kind: "building" } \| { kind: "built", set }` | `./plugins`、`./app`、`./surfaces` |

**1.8.0 的增量怎么读**：这批不是新协议，而是把"内存里的读"做成可声明的东西——`self.cache(table, …)` 把表行留在 owner 进程、每次 adopted commit 后同步，`tx.check` 在提交步里读它，`cache.subscribe`/`self.subscribeCommit` 给变更流，`rows()` 给全量遍历；`ordered(Row, …)`/`self.ordered` 声明有序源，list 按窗口读，`WholeList<T>` 是"不带 options 的 `self.list`"的整表结果；`schemaFingerprint` 让应用为自己在 Chord 之外存的形状拿同一份指纹（文档里保存的就是它）；`PluginsState.base`/`Plugins.changedBase` 把"哪些 base 文件变了"从布尔变成有序文件列表。除 `PluginsState`/`Plugins.changedBase` 在 `./plugins` 外，其余都从根 export 可用；没有新增子路径。

## 入口点（26 条内容 exports + `./package.json` 指针，全部核验自 `package.json`）

分组（运行位置见 `README.md` 的表）：**双端** `.`（contracts/errors/hosts/facets/documents/derives/natives/jobs/links/registries/store/client 共享面）、`./context`、`./delta`、`./json`、`./watch`、`./output`、`./sync`、`./sqlite`、`./telemetry-sqlite`、`./telemetry-ingest`；**存储适配** `./sqlite/node`、`./sqlite/cloudflare`、`./telemetry-sqlite/node`；**Node 侧** `./http`、`./workers`、`./compression`、`./workers/child`、`./plugins`、`./plugins/runtime`、`./app`、`./app/files`、`./surfaces`、`./tui/launcher`；**客户端** `./web`、`./react`、`./tui`。

## 三份文档并读（不要只读 design.md）

| 文件 | 行数 | 回答什么 |
|---|---|---|
| `docs/design.md` | 5,022（31 章） | **是什么**：§3 hosts/links、§6 objects、§9 documents、§10 store、§21 reload、§23 optional components、§29 telemetry、§30 cost model |
| `docs/decisions.md` | 4,793（33 章） | **为什么不是另一种做法**：被否掉的方案与理由 |
| `docs/slices.md` | 711（slice 1–15 + ticks/ERNDL 线） | **怎么分步建** + 每个 slice 的 Carry-over（AGENTS.md 规定 carry-over 必须随同一 change 落地） |

另有 `docs/plugin-authoring.md`（插件作者指南）与 17 个专题目录（`admission/`、`http-workers/`、`guide-plugins-hosts/`、`store/`、`tutorial/`、`i18n/` 等），共 49 篇 md（含各 slice 规格）。可运行示例：`test/examples/` 递归 **258 个 `.ts`**（顶层 29 个示例目录 / 65 个文件；durable `test/examples/` 同格式）。

## 与 v1 的断裂（读旧材料时的对照表）

| 旧（v1，已删除） | 现（v2） |
|---|---|
| `@earendil-works/chord` 根 export = v1；`./next` = v2 | 根 export = v2；`./next` 导出**不存在** |
| v1 的 placement `hostNamed`/`hostFamily`、`GetOptions.at` | v2 的 host 归属在 contract 上声明（design §3/§5） |
| v1 的 `PROTOCOL_VERSION = 4`、帧形状、window/pendingCap | v2 的 wire 在 design §22（v2 的 `PROTOCOL_VERSION` 也是 **4**，但含义不同：1.5.1=1、1.7.0=2、1.8.0=4（同轮中间态 3 是 follows）；数值撞车不是同一个协议） |
| v1 的 cell/`linger`/`retire`/async `get` 语义 | v2 的 documents/state/references（§6–§9、§11） |
| 模块 `src/next`（146 `.ts`）+ `src/next-node`（29） | `src/` 21 个模块 + 根部 7 个 `.ts`，共 **367** 个 `.ts`（`node/` 80：app 24、plugins 14、http 13、surfaces 11、workers 9、tui 7、根部 2） |

## 锚点

- `packages/chord/package.json`：26 条内容 exports + `./package.json` 指针；deps `pi-schema` + `pi-telemetry`（pin 1.8.0）；optional peers `esbuild`/`ws`/`react`（ranges）
- `packages/chord/CHANGELOG.md`：10 段（1.2.0–1.8.0；1.5.1 是"v2 转正 + v1 删除 + slices 9–13"集中版；1.7.0 是 slice 15，1.8.0 是 13 条 Breaking）
- `packages/chord/README.md`：对象模型摘要 + 全部入口点表（写本页时的对照基准）
- `packages/chord/docs/`：49 篇 md（design/decisions/slices/plugin-authoring + slice 规格）+ 17 个专题目录
- 消费者：`packages/durable`、`packages/env`、`apps/p2`、`apps/p3`、`apps/p4`（pin 1.8.0）；`packages/coding-agent` **无** chord 依赖
- 状态：包本身按 semver 记录；`/sync` 仍标注 experimental

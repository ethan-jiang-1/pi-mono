# pi-schema：无 eval 的闭包 JSON Schema 校验器

当运行时从 Node 扩展到 Cloudflare Workers、严格 CSP 浏览器沙箱以及动态抵达的 MCP 工具定义时，Ajv 在禁止动态代码生成时直接抛出 `EvalError`，而 TypeBox/Zod 回退解释器后嵌套联合对象校验慢一个数量级以上、3,200 个 schema 还要吃掉 50–170 MB 堆内存。`@earendil-works/pi-schema` 选择一条更克制的路：**零运行时依赖、不用 `eval` 或 `new Function`，把 JSON Schema 一次性编译为纯 JS 闭包**。

![packages/schema：无 eval 闭包编译器与消费边界](figures/schema-zero-eval.svg)

先记住四条硬边界：

- **依赖方精确 6 个 `packages/`（不含 `codemode`）**：`agent`、`ai`、`chord`、`coding-agent`、`durable`、`mcp`（外加 `apps/p2`、`apps/roam`）。`packages/codemode` 只依赖 `quickjs-wasi`，零 pi 依赖。
- **扩展编写面与运行校验面有意分离**：`coding-agent` 的 `VIRTUAL_MODULES` 与宿主 `peerDependencies` **不包含 `pi-schema`**；扩展作者继续写 TypeBox 或纯 JSON Schema，但所有工具入参进入 `pi-ai` 的 `utils/validation` 后统一由 `pi-schema` 执行三趟 coercion 与校验。
- **`Type.Refine()` / `Format.Set()` / `Type.Codec()` 在校验阶段不执行**：`pi-schema` 只认标准 JSON Schema 语义与内置 21 项格式，自定义校验须放进工具 `execute()`。
- **根导出 `.` 严禁引入 `./formats`**：`scripts/check-entry-graphs.mjs` 强制锁死根入口 `maxFiles: 10`，且 `durable/./tools` 禁引 `formats/`、`mcp` 根入口禁值导入 `schema/src/`。

---

## 深水区：基准对比、构建器、三趟 Coercion 与边界门禁

> **定位（硬事实）**：`@earendil-works/pi-schema`（`packages/schema/`，43 个源码 `.ts` 文件，零运行时依赖）是 pi-mono 全栈共享的 JSON Schema（Draft 2020-12 与 Draft 7）构建器与校验引擎。它把 schema 一次性编译为纯 JavaScript 闭包，不使用 `eval` 或 `new Function`，体积约 8.5 KB（min + gzip），在官方 JSON-Schema-Test-Suite 核心测试中通过 **2,222 / 2,223** 项（Draft 2020-12 通过 1,297 / 1,298，Draft 7 通过 925 / 925），启用可选格式校验后在 Draft 2020-12 format 套件中通过 **895 / 895** 项。

## 它解决什么问题（为什么替代 TypeBox / Ajv）

在引入 `pi-schema` 之前，Pi 生态长期依赖 TypeBox 与 Ajv 做工具参数校验与契约描述。随着运行时扩展到 Cloudflare Workers、浏览器严格 CSP 沙箱与大量动态到达的 MCP / 扩展 schema，原有方案暴露出四个结构性矛盾（解释）：

1. **严格 CSP 与无 `eval` 约束**：Ajv 在禁止动态代码生成（`--disallow-code-generation-from-strings` / 严格 CSP / Workers）时 `compile()` 直接抛出 `EvalError`；TypeBox 与 Zod 回退到解释器后吞吐暴跌一个数量级以上（例如含 tagged union 的嵌套对象：TypeBox 从 475 ns 退化至 44 µs，而 `pi-schema` 保持 411 ns）。
2. **动态 schema 无法靠构建期代码生成覆盖**：Ajv 的 standalone 或 ata 的编译期代码生成只能覆盖构建时已知的 schema，无法处理运行时才抵达的 MCP server 工具定义或用户扩展 schema，且按 3,200 个 schema 计会引入 40–68 MB 模块堆开销。
3. **编译延迟、内存与包体积**：`pi-schema` 单 schema 编译约 20 µs、首次校验 0.8 µs，3,200 个独立 schema 仅占 **7.1 MB** 堆内存，压缩后仅 **8.5 KB**；且零外部运行时依赖，适合直接嵌入 `ai`、`chord`、`durable`、`mcp`、`agent`、`coding-agent` 全链路。
4. **工具参数宽松输入与 TypeBox 生态过渡**：LLM 工具调用经常输出数字字符串（`"42"`）、布尔字符串（`"true"`）、单值代替单元素数组或给可选字段填 `null`，需要统一且不修改原对象的 coercion；同时外部扩展已经广泛使用 TypeBox 1.x 书写参数 schema，底层切换不能破坏扩展源码兼容性。

下表摘自 `packages/schema/README.md` 基准测试（Node 24.4.1 / i9-13900 单核，硬事实）：

| 指标 | pi-schema | Ajv 8.20 | TypeBox 1.3.27 | Zod 4.6.7 | cfworker 4.1.1 |
|---|---:|---:|---:|---:|---:|
| Draft 2020-12 core（1,298） | **1,297** | 1,236 | 1,276 | 693 | 1,249 |
| Draft 7 core（925） | **925** | 917 | 924 | 632 | 918 |
| Draft 2020-12 format（895） | **895** | 750 | 895 | 412 | 740 |
| 嵌套 tagged union（无 eval / 严格 CSP） | **411 ns** | fails | 44 µs | 3.4 µs | 44 µs |
| MCP schema 含 `$ref`（无 eval） | **164 ns** | fails | 39 µs | 2.0 µs | 13 µs |
| 3,200 个不同 schema 堆内存 | **7.1 MB** | 59.7 MB | 54.7 MB | 170.8 MB | 7.6 MB |
| 浏览器 bundle（min + gzip） | **8.5 KB** | 39.7 KB | 35.2 KB | 24.4 KB | 5.8 KB |

## API 与编译模型

### 类型化构建器（`packages/schema/src/builders.ts`）

所有构建器均返回**纯 JSON Schema 对象**（`Schema<T>` 仅在 TypeScript 类型层附加 `unique symbol` 品牌，运行时不附带任何额外元数据），不修改传入对象，兼容 `Object.freeze()` 冻结 schema，可直接 `JSON.stringify` 或交给模型工具声明：

| 构建器 | 生成 JSON Schema | 静态类型 `Static<S>` |
|---|---|---|
| `str(opts?)` / `num(opts?)` / `int(opts?)` | `{ type: "string" \| "number" \| "integer", ... }` | `string` / `number` |
| `bool()` / `nul()` / `unknown()` | `{ type: "boolean" }` / `{ type: "null" }` / `{}` | `boolean` / `null` / `unknown` |
| `lit(value)` / `oneOf([...])` | `{ const: value }` / `{ enum: [...] }` | 字面量 / 联合字面量 |
| `obj(props, { open? })` + `opt(schema)` | 默认封闭对象（`additionalProperties: false`）；`open: true` 放开额外属性 | `{ a: string; b?: number }` |
| `arr(items, opts?)` / `tuple([...])` / `map(value)` | `{ type: "array", items }` / `prefixItems` / `additionalProperties` | `T[]` / 元组 / `Record<string, T>` |
| `union([...])` / `nullable(schema)` | `{ anyOf: [...] }` / `{ anyOf: [schema, { type: "null" }] }` | 联合类型 / `T \| null` |
| `bytes(opts?)` / `bigint(opts?)` | `{ type: "bytes" }` / `{ type: "bigint" }`（非 JSON 进程内扩展） | `Uint8Array` / `bigint` |
| `unsafe<T>(schema?)` / `recursive<T>(id, build)` | 原样 schema / 带 `$id` 与 `$ref` 的自引用 schema | 显式 `T` |

额外设计细节（硬事实）：

- **Tagged union 快路径**：当 `union([...])` 的各分支是带 `lit()` 判别字段的对象时，编译器按 tag 分派，只执行命中的分支并在失败时直接报告 `/kind` 处允许的枚举集合。
- **标量值语义**：`num()` 与 `int()` 拒绝 `NaN`、`Infinity`、`-Infinity`；可选属性值为 `undefined` 视作缺失，而必填属性值为 `undefined` 仅在 schema 允许 `undefined`（如 `Type.Undefined()` / `Type.Unknown()` / `Type.Any()`）时通过；`equal(a, b)` 提供与 `const`/`enum`/`uniqueItems` 一致的 JSON 深度相等（替代 TypeBox `Value.Equal`）。
- **`default` 仅为注解**：所有构建器接受 `title`/`description`/`examples`/`deprecated`/`default`，校验器绝不回填默认值，避免静默篡改数据。

### `compile()`、`Validator` 与 `CoercingValidator`（`packages/schema/src/validator.ts`）

`compile(schema, options?)` 返回两类不可变校验器：

- **`Validator<T>`**（默认模式）：
  - `check(value): value is T`：纯布尔快路径类型守卫，可脱离实例单独传递，绝大多数 schema 零分配；对象/数组循环对 `const`、小 `enum`、基础类型、数值界、字符串长度与正则做内联检查，封闭对象优先按声明顺序取键。
  - `errors(value): ValidationError[]`：按需懒构造 `Explainer`（首次校验失败时才构建并缓存），输出 JSON Pointer 路径（如 `/edits/0/oldText`）、keyword 与错误说明，缺失/未知字段直接定位到字段本身。
  - `validate(value): ParseResult<T>`：返回 `{ ok: true, value }` 或 `{ ok: false, errors }`，只校验不做克隆、默认填充或转换（严格替代用于纯校验的 `Value.Parse`）。
- **`CoercingValidator<T>`**（`compile(schema, { coerce: true })`）：
  - 继承 `Validator<T>`，并在首次调用时懒构建 `Coercer`（不开启时 `check` 零额外代价）。
  - `coerce(value)`：按需结构共享拷贝，仅复制被改动的路径；无改动时原样返回 `value`，绝不修改输入。
  - `parse(value)`：先 `coerce(value)` 再 `validate(...)`，返回 `{ ok: true, value }` 或 `{ ok: false, errors }`。

`coerce()` 严格按顺序运行三趟规则（`packages/schema/src/coerce.ts`）：

1. **Pass 1 — 丢弃可选 `null`**：对 `properties`、`patternProperties`、`additionalProperties` 下的可选属性，若值为 `null` 且其 schema 拒绝 `null`，则移除该属性（如未提供）。
2. **Pass 2 — TypeBox 1.3.27 `Value.Convert` 关键字转换**：按 JSON Schema 关键字分派（`$ref` → `const`/`enum` → `anyOf`/`oneOf` → `allOf` → `type`），包括数字字符串转 `number`/`integer`（截断小数）、`"true"`/`"false"`/`1`/`0` 转 `boolean`、单值包装为单元素 `array`（元组不包装）等；同一调用内对 `$ref` 转换结果做缓存，防止递归联合重复展开。
3. **Pass 3 — Ajv `coerceTypes` 兜底转换**：处理 Pass 2 遗留的类型数组（如 `["integer", "null"]`）。Pass 2 与 Pass 3 冲突时 Pass 2 优先（例如必填 `string` 收到 `null` 转为 `"null"` 而非 `""`）。

关键编译选项（`CompileOptions`）：

- `draft`：`"2020-12"`（默认）或 `"7"`（支持 Draft 7 `dependencies` 与数组形态 `items`/`additionalItems`）。
- `formats`：格式校验表；省略时 `format` 按 2020-12 规范仅作注解。
- `schemas`：按 URI 注册远程 `$ref` 文档；支持 `$id`、`$anchor`、`$dynamicRef`、`$dynamicAnchor` 与 `unevaluatedProperties`/`unevaluatedItems`。
- `unresolvedRefs`：默认 `"throw"`；设为 `"reject"` 时悬空 `$ref` 编译为恒 `false`（仅在该节点报错 `unresolved reference <ref>`），专门用于结构可能残缺的外部 MCP server schema。

### 无需导入 TypeBox 的 TypeBox 1.x 类型兼容（`packages/schema/src/typebox-static.ts`）

`Static<S>` 优先检测 TypeBox 1.x 的结构化类型标签（`'~kind'`、`'~optional'`、`'~readonly'`、`'~unsafe'`），在**完全不依赖也不导入 `typebox`** 的前提下直接还原常见 TypeBox schema 的静态类型：

- 完整映射：`String`、`Number`、`Integer`、`Boolean`、`Null`、`Literal`、`Array`、`Object`（含 `Type.Optional` 与 `Type.Readonly`）、`Union`、`Record`（含整数/数字键正则识别）、`Enum`、`Tuple`、`BigInt`、`Undefined`、`Unsafe`、`Unknown`、`Any`。
- 其他 TypeBox 高级构造（`Intersect`、`Cyclic`、`Ref` 等）及任意非构建器 JSON Schema 对象回退为 `unknown`。
- 运行时上，TypeBox 1.x 产出标准 JSON Schema，可直接传入 `compile()`；其中 `{ type: "bigint" }` 与 `{ type: "undefined" }` 亦受支持，但非 JSON Schema 特性（`Function`、`Symbol`、`Type.Refine`、`Type.Codec`）不予执行。

## 入口图隔离与体积预算

`packages/schema/package.json` 严格只暴露两个入口点，并由 `scripts/check-entry-graphs.mjs` 在 `npm run check` 阶段强制门禁（硬事实）：

| 导出路径 | 源码入口 | 门禁约束（`scripts/check-entry-graphs.mjs`） | 用途 |
|---|---|---|---|
| `.` | `packages/schema/src/index.ts` | `maxFiles: 10`，`forbid: ["schema/src/formats/"]` | 构建器、编译器、`Validator`、`CoercingValidator`、`equal` |
| `./formats` | `packages/schema/src/formats/index.ts` | 无额外禁止项，按需显式引入 | 21 项格式校验器（JSON Schema 2020-12 全部标准格式 + `url` + `json-pointer-uri-fragment`），改编自 TypeBox 1.3.27（MIT，许可见 `packages/schema/THIRD_PARTY_NOTICES/typebox-LICENSE`，约 40 KB） |

这套边界直接传导至下游包的入口图预算：

- `packages/ai` 的 `./utils/validation` 在 `scripts/check-entry-graphs.mjs` 中享有独立覆盖预算（`maxFiles: 42`），因为它加载了 `pi-schema` 根入口 + `./formats` 来校验工具调用参数；而 `packages/ai` 的 `./models` 与其余 `./utils/*` 禁止触碰 `utils/validation.ts`。
- `packages/durable` 的 `./tools`（`maxFiles: 27`）仅使用 `pi-schema` 构建器，显式禁止引入 `packages/schema/src/formats/`。
- `packages/mcp` 的根入口 `.`（`maxFiles: 18`）显式 `forbid: ["packages/schema/src/", "mcp/src/config-schema.ts"]`：根入口只做 type-only 引用，真正的 `pi-schema` 构建器被隔离在 `@earendil-works/pi-mcp/config-schema`（`packages/mcp/src/config-schema.ts`）中供应用拼装 `mcp.json` schema。

## Monorepo 依赖地图（精确 6 个 Workspace 依赖方）

在 `packages/` 层的 12 个包中，直接依赖 `@earendil-works/pi-schema` 的工作区包**精确为 6 个**；另有 2 个 `apps/` 消费方（硬事实，核验自各 `package.json`）：

| 层级 | 包 / 应用 | 使用方式 |
|---|---|---|
| `packages/` (1/6) | `packages/agent`（`@earendil-works/pi-agent-core`） | 代理工具定义与 `Static` 参数类型推断 |
| `packages/` (2/6) | `packages/ai`（`@earendil-works/pi-ai`） | `packages/ai/src/utils/validation.ts` 作为统一工具参数校验引擎：按 schema 对象在 `WeakMap<object, CoercingValidator>` 缓存 `compile(schema, { formats, coerce: true, unresolvedRefs: "reject" })`，对 `structuredClone(toolCall.arguments)` 执行 `parse()` 并将 JSON Pointer 错误格式化为点分路径（如 `edits.0.oldText`） |
| `packages/` (3/6) | `packages/chord`（`@earendil-works/chord`） | 对象契约、store schema、wire payload 与参数校验 |
| `packages/` (4/6) | `packages/coding-agent`（`@earendil-works/pi-coding-agent`） | 配置 schema 组合（如 `packages/coding-agent/src/core/mcp-config-schema.ts` 与 `packages/coding-agent/src/core/pi-ai-schemas.ts`） |
| `packages/` (5/6) | `packages/durable`（`@earendil-works/pi-durable`） | Harness 工具参数校验与 `./tools` 文件工具构建器 |
| `packages/` (6/6) | `packages/mcp`（`@earendil-works/pi-mcp`） | 仅在 `./config-schema` 子路径使用构建器；根入口 `.` 禁止值导入 `packages/schema/src/` |
| `apps/` | `apps/p2`、`apps/roam` | 应用层插件与契约 schema |

**明确的非依赖方边界**：

- **`packages/codemode` 不依赖 `pi-schema`**——其唯一运行时依赖是 `quickjs-wasi`，没有任何内部工作区依赖。
- `packages/env`、`packages/telemetry`、`packages/tui`、`packages/evals` 均不直接依赖 `pi-schema`。

## 扩展作者边界（TypeBox 编写 vs `pi-schema` 执行）

在 `packages/coding-agent` 的扩展宿主体系中，schema 编写面与运行时校验面被有意解耦（硬事实）：

1. **宿主模块映射不包含 `pi-schema`**：`packages/coding-agent/src/core/extensions/virtual-modules.ts` 的 `VIRTUAL_MODULES` 与 `packages/coding-agent/docs/packages.md` 声明的 **5 个宿主提供 `peerDependencies`** 仅包含：
   - `@earendil-works/pi-ai`
   - `@earendil-works/pi-agent-core`
   - `@earendil-works/pi-coding-agent`
   - `@earendil-works/pi-tui`
   - `typebox`（含 `typebox/compile`、`typebox/value` 及历史别名 `@sinclair/typebox*`）
   `@earendil-works/pi-schema` **不在** `VIRTUAL_MODULES` 或宿主 `peerDependencies` 中。扩展作者要么使用 `import { Type } from "typebox"` 编写工具参数 schema（或直接写纯 JSON Schema），要么自行将 `@earendil-works/pi-schema` 声明为普通 npm 依赖并随包安装/打包。
2. **运行时统一通过 `pi-schema` 校验**：无论工具 schema 由 TypeBox、纯 JSON Schema、MCP server 还是 `pi-schema` 构造，进入 `packages/ai/src/utils/validation.ts` 后均经由 `pi-schema` 编译并启用 `{ formats, coerce: true, unresolvedRefs: "reject" }` 执行。
3. **跨边界行为差异（来自 `packages/coding-agent/docs/extensions.md`）**：
   - **不会执行的 TypeBox 非 JSON Schema 特性**：
     - `Type.Refine()` 不会在参数校验阶段运行（需在工具 `execute()` 内自行检查）；
     - 通过 TypeBox `Format.Set()` 注册的自定义格式不会被校验（仅校验标准 2020-12 格式 + `url` + `json-pointer-uri-fragment`）；
     - `Type.Codec()` 不会执行解码，`execute()` 收到的是 JSON 值；
     - `Type.BigInt()`、`Type.Undefined()`、`Type.Void()` 在 JSON 工具入参中始终被拒。
   - **所有工具统一获得的能力**：
     - 普通 JSON Schema 工具与外部 MCP 工具与 TypeBox 工具一样获得三趟宽松 coercion（数字字符串、`"true"`、单值转数组、可选 `null` 丢弃）；
     - 悬空 `$ref` 仅拒绝该字段而不炸毁整个工具编译；
     - 属性名按字面匹配（不按正则），`additionalProperties` 仅作用于未声明属性；错误信息统一使用 `pi-schema` 格式（如 `- path: missing`、`- limit: expected number, got string`）。
   - **同实例 `opt()` 约束**：在组合 `packages/mcp/src/config-schema.ts` 这类导出 `opt()` 属性映射的 schema 时，由于 `obj()` 按类实例（`Optional`）识别可选字段，应用必须使用与被组合包相同的 `@earendil-works/pi-schema` 副本。

## 源码锚点

- `packages/schema/README.md`：设计说明、构建器表、三趟 coercion 规则与完整基准数据
- `packages/schema/package.json`：`.` 与 `./formats` 导出声明、零运行时依赖、`THIRD_PARTY_NOTICES` 发布文件列表
- `packages/schema/src/index.ts` / `builders.ts` / `validator.ts` / `compiler.ts` / `coerce.ts` / `explain.ts` / `resolver.ts` / `typebox-static.ts`：核心实现
- `packages/schema/src/formats/index.ts` 与 `packages/schema/THIRD_PARTY_NOTICES/typebox-LICENSE`：可选格式校验入口与第三方许可
- `scripts/check-entry-graphs.mjs`：`.` 10 文件预算与下游包隔离规则
- `packages/ai/src/utils/validation.ts`：工具调用参数校验入口与 `WeakMap` 校验器缓存
- `packages/coding-agent/src/core/extensions/virtual-modules.ts` 与 `packages/coding-agent/docs/extensions.md`：扩展模块映射与 TypeBox/`pi-schema` 运行边界

---

## 版本史

<!-- archive -->
- **v1.5.0**：首次发布 `@earendil-works/pi-schema`，以零依赖、无 `eval` 闭包编译器替代 TypeBox/Ajv 作为核心 JSON Schema 校验引擎；包含基础构建器、`Validator`/`CoercingValidator`、三趟 coercion、`unresolvedRefs: "reject"`、`./formats` 独立入口与 TypeBox 1.x 静态类型映射。
- **v1.5.1**：新增 `unsafe<T>`、`recursive<T>`、`Validator.validate()`、`bigint()`、`equal(a, b)` 及 TypeBox `Enum`/`Tuple`/`BigInt`/`Undefined` 映射；对象/数组循环与 `nullable` 路径内联优化（提速 16%–45%）；`num()`/`int()` 拒绝 `NaN`/`Infinity`；许可目录由 `LICENSES/` 改名为 `THIRD_PARTY_NOTICES/`（修复 Vite 误识别包许可）；修复带目录相对 `$id` 下本地 `$ref` 重复拼接问题（#11697）。
- **v1.5.2 → v1.11.0**：随 monorepo 保持同步版本，成为 `agent`/`ai`/`chord`/`coding-agent`/`durable`/`mcp` 6 包与 `apps/p2`/`apps/roam` 的统一 schema 底座。
<!-- /archive -->

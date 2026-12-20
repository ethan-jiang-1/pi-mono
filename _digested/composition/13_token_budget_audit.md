# 13. Token 预算审计

Pi 的上下文成本是实时计费的，很多“怎么变慢又变贵”的排查最后都落到同一个反直觉现象：问题不在模型，而在把大型 MCP server 设成了 `direct` 暴露、挂了几十个用不到的 skill 目录，或不知道 `cacheWarming: "idle"` 会在空闲期最多保活 30 分钟。本篇把所有常驻成本、控制旋钮与审计入口摆到一张账上。

- **先分“启动常驻”与“按需付费”**：`AGENTS.md`、`<available_skills>` 目录摘要、`direct` 工具 schema 和 `before_agent_start` 注入每轮必付；prompt template 和 skill 正文按需付。
- **最大杠杆是 `codemode` + `inlineBudget: 0`**：保持 MCP 默认 `codemode`（或 `deferred`），脚本经 `api()` 按需查签名，避免把几十个工具的完整 schema 塞爆系统提示。
- **看懂 `cacheWarming: "idle"`（仅全局层）**：默认在 TTL 90% 处、预期净省 ≥ \$0.05 时刷新（streaming 上限 60 分钟，idle 上限 30 分钟）；打开 `notices.cacheWarming` / `cacheMisses` 配合 `/compact` 基线即可实测。

## 用户问题

Pi 的 token 是实时收费的。每加一个配置、扩展、skill 或 MCP 工具声明，都在增加上下文消耗。怎么定量理解每一层配置、内置工具、codemode、MCP 暴露档位以及 cache warming 对总成本的影响，又怎么审计自己的实际基线？

## 基准

| 状态 | token 消耗 | 来源 |
|---|---|---|
| 裸 pi 启动 | ~5.3k | `_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C3（社区实测参考） |
| 平均每个 assistant turn | ~2-5k（输出）+ ~10-30k（输入） | 因模型和任务差异巨大 |
| CC 产品逻辑 | ~20k（第一句话前已注入） | 同上来源的对比 |

**5.3k 是配置审计的对照起点**——每加一层配置，都要清楚它是在启动时常驻系统提示，还是在调用时按需进入上下文。

## 每类配置的 token 成本

### 1. `AGENTS.md`

```text
估算：~8 token / 行（英文），~12 token / 行（中文）
30 行 AGENTS.md ≈ 300-360 token（每个会话常驻）
```

### 2. Prompt template

```text
启动时不注入正文；仅在输入 /<命令> 时展开为用户消息。
每次调用 ≈ 50-200 token（取决于模板正文长度）。
```

### 3. Skill

```text
启动时仅将每个 skill 的 name、description 与路径放入 <available_skills> 目录（~30-50 token / skill）。
若 settings.json 的 skills 数组挂载 37 个技能，目录元数据 ≈ 1100-1850 token；
完整 SKILL.md 正文只在模型主动 read 或用户执行 /skill:name 时才进入上下文。
```

### 4. Extension

```text
事件监听本身不消耗 token；只有注入 prompt 或注册直接工具声明才会增加输入：
- before_agent_start 注入 200 token 指令 → 每次运行 +200 token
- tool_call / tool_result / agent_end 仅做拦截或记录 → 0 prompt token
- UI widget / status / notify → 0 prompt token
```

### 5. `defaultTools` 与 8 个内置工具

Pi 共有 **8 个内置工具**：默认激活 **4 个**（`read`、`bash`、`edit`、`write`），其余 **4 个**（`grep`、`find`、`ls`、`powershell`）可通过 `settings.json` 的 `defaultTools` 或 CLI `--tools` 按需启用：

```text
默认 4 工具（read/bash/edit/write）→ 开启全部常用只读工具（+grep/+find/+ls）增加少量工具声明；
Windows 场景可按需启用 powershell（例如 ["-bash", "+powershell"]）。
defaultTools 本身只是选择声明面，未选中的内置工具不会占用工具 schema token。
```

### 6. Codemode（`codemode.inlineBudget`）与 MCP 工具暴露预算

内置 `packages/mcp`（`builtin:mcp`）与 `packages/codemode`（`builtin:codemode`、`builtin:tool-search`）把“工具可用”和“工具声明塞进 prompt”拆开，这是当前最大的 token 预算杠杆：

| 暴露档位（`exposure` / `ToolExposure`） | 是否在每次请求中声明给模型 | 上下文成本特征 | 适用场景 |
|---|---|---|---|
| **`codemode`**（MCP 默认） | 否（仅在 `codemode` 区块列出 server 命名空间与一行摘要） | **接近零声明开销**；脚本在 QuickJS 沙箱内通过 `api()` / `searchTools()` 按需发现并聚合结果 | 绝大多数 MCP server，尤其是工具多或返回体大的服务 |
| **`deferred`** | 否（直到模型调用 `tool_search` 加载命中工具） | 初始仅列命名空间摘要；命中加载后的工具写入分支 transcript 并在该分支保持声明 | 工具多但希望发现后由模型直接调用的 MCP server |
| **`direct`** | 是（像内置工具一样全量声明） | **每工具常驻完整 schema token**；且首轮提示会等待 `direct` server 连接（最多 10 秒） | 工具少、几乎每轮都会用到的高频工具 |
| **`model-only`**（扩展工具级别） | 是（活跃时直接声明，不可被 `executeTool` 嵌套调用） | 常驻单个编排工具的固定描述（如 `codemode`、`tool_search`） | 编排型或交互型工具 |
| **`hidden`** | 否（已注册但不可达） | 0 | 暂时屏蔽的 server 或危险子工具（配合 `toolExposure`） |

两个关键控制旋钮（见 `packages/coding-agent/src/core/settings-schema.ts` 与 `docs/codemode.md`）：

- **`codemode.inlineBudget`**（默认 **`0`**）：允许 `codemode` 系统提示区块用于内联工具 TypeScript 声明的估算 token 上限（按字符数 / 4）。默认为 `0` 意味着**不内联任何额外工具声明**，只列工具名或命名空间，脚本用 `api()` 按需查询——避免挂上几十个 MCP 工具后把系统提示撑爆。
- **`codemode.mode`**（默认 **`"on"`**，可选 **`"only"`**）：`"on"` 保持直接工具声明；`"only"` 将活跃的内置与扩展工具也从直接工具声明中隐藏，全部收口到 `codemode` 区块中通过脚本调用，并按需把大量中间结果（如长达 1 MiB 的 bash 输出或大段 MCP 返回）先在脚本内过滤再交给模型。
- **防破坏 prompt cache 的增量更新**：当延迟连接的 MCP server 连上并补齐摘要时，Pi 把更新后的 `codemode` / `mcp_servers` 区块追加到对话末尾，而不是原地重写早先的系统消息与工具声明，从而保住前序消息的 prompt cache 前缀。

## Cache warming：用受控保活对冲缓存失效

传统审计假设每轮输入要么全价、要么被动依赖 provider 缓存窗口。Pi 通过共享策略模块 `packages/ai/src/cache-warming.ts` 和会话调度器 `packages/coding-agent/src/core/cache-warmer.ts` 主动管理缓存保活。

**默认值与策略事实**：

- **默认档位**：`settings.json` 的 `cacheWarming` 默认为 **`"idle"`**（定义于 `packages/coding-agent/src/core/settings-defaults.ts`，**仅全局层生效**，可选 `"off" | "streaming" | "idle"`）。`"streaming"` 只在活跃运行中（如长工具执行期间）保活；`"idle"` 在运行结算后的空闲期也继续保活。
- **策略与数字归属 `packages/ai/src/cache-warming.ts`**（各宿主共享）：
  - **刷新时机**：`getCacheWarmingDelayMs(ttlMs)` 在 TTL 的 **90%** 处刷新，且至少保留 **10 秒**余量（TTL <= 10 秒则不刷）。
  - **经济性阈值**：`CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS = 0.05`（期望净节省不足 \$0.05 时返回 `"stop"` 不刷）。
  - **期望节省公式**（`evaluateCacheWarming`）：`continuationProbability * missCost - warmCost`，其中 `warmCost` 是一次 cache read + 1 output token 的费用，`missCost` 是缓存失效后的重计费差额；`streaming` 阶段续聊概率为 `1`，`idle` 阶段使用实测常数 `CACHE_WARMING_IDLE_CONTINUATION_PROBABILITY = 0.15`。
  - **安全时间上限**：`CACHE_WARMING_MAX_AGE_MS` 为 **60 分钟**（streaming 上限），`CACHE_WARMING_MAX_IDLE_AGE_MS` 为 **30 分钟**（idle 上限）；刷新请求本身不延长这两个固定窗口。
  - **可重放检查**：`isCacheWarmingReplayable` 会跳过不支持安全 1-token 重放的请求（例如未启用 adaptive thinking 的 Anthropic budget-based thinking 请求），且模型未声明对应 retention tier 的 `promptCache` TTL 时自动停用。
- **调度与扩展钩子归属 `packages/coding-agent/src/core/cache-warmer.ts`**：
  - `CacheWarmer` 管理定时器、错失截止时间检测、用量记账（`appendUsage("cache_warm", ...)`，计入会话总费用但不进入模型上下文）和 `/session` 状态展示。
  - 每次刷新前触发 `cache_warming_decision` 事件，扩展可覆写 `action`（`"warm"` 或 `"stop"`）；设置 `"notices": { "cacheWarming": true, "cacheMisses": true }` 可在 TUI 直接观测刷新费与缓存未命中重计费。

**对预算审计的实际影响**：

1. **长工具链不再频繁吃全价输入**：执行耗时测试或编译时，保活使后续 turn 维持 cache-read 价格。
2. **空闲挂机有明确硬顶**：`"idle"` 默认最多持续 30 分钟且受 \$0.05 期望节省门槛约束；若完全不希望空闲发刷新请求，可在全局 `settings.json` 设为 `"cacheWarming": "streaming"` 或 `"off"`。
3. **按模型调压缩预算**：`compaction.modelOverrides` 允许按 `"provider/modelId"` 独立调整 `reserveTokens`（默认 `16384`）与 `keepRecentTokens`（默认 `20000`），在大上下文窗口模型上减少压缩次数，在小窗口或高单价模型上更早收口。

## 审计方法

### 方法 1：观察 `/compact` 后的不可压缩基线

```text
/compact
```

压缩后剩余的上下文 token 数近似等于你的常驻配置基线（系统提示 + 直接工具声明 + `AGENTS.md` + `<available_skills>` 目录 + 摘要）。

### 方法 2：打开费用提示与 `/session` 检查

在全局 `settings.json` 中开启 `notices.cacheMisses`、`notices.cacheWarming`、`notices.compactionCosts`，并用 `/session` 查看当前分模型成本与下一轮 cache warming 决策。

### 方法 3：使用 `tps` 类扩展监控每轮产出

```typescript
pi.on("agent_end", (event, ctx) => {
    // 从 event.messages 汇总本轮 assistant usage
    ctx.ui.notify(`turn finished (${event.messages.length} messages)`, "info");
});
```

## 常见陷阱

| 陷阱 | 症状 | 修复 |
|---|---|---|
| 把大型 MCP server 设为 `direct` 暴露 | 启动即塞入几十个工具 schema，且首轮等待连接 | 改回默认 `codemode` 或 `deferred`，仅对 1-2 个高频工具用 `toolExposure` 设 `direct` |
| 盲目调大 `codemode.inlineBudget` | 每次请求重复携带大量内联 TypeScript 声明 | 保持默认 `0`，让脚本通过 `api()` 按需查签名 |
| 全局 `AGENTS.md` 写超过 100 行 | 每个会话都常驻支付，且稀释指令注意力 | 精简到 30-50 行，流程迁出到 prompt template |
| `skills` 数组挂载几十个不常用目录 | `<available_skills>` 元数据常驻 1k-2k+ token | 按项目裁剪或用 `packages` 对象过滤只保留常用项 |
| 扩展在 `before_agent_start` 每次注入大段文本 | 首轮延迟与常驻 token 同步上升 | 改为 `tool_call` 拦截或按条件注入 |

## 锚点

- `packages/ai/src/cache-warming.ts`：cache warming 策略、TTL 刷新时机（`getCacheWarmingDelayMs`）、成本模型（`evaluateCacheWarming`）与全部常量
- `packages/coding-agent/src/core/cache-warmer.ts`：`CacheWarmer` 调度、`cache_warming_decision` 钩子与 `/session` 格式化
- `packages/coding-agent/src/core/settings-defaults.ts`：`cacheWarming: "idle"`、`codemode.inlineBudget: 0`、`compaction` 默认值
- `packages/coding-agent/src/core/tools/index.ts`：8 个内置工具定义（`ToolName`）与默认 4 工具集（`createCodingToolDefinitions`）
- `packages/coding-agent/docs/mcp.md`、`packages/coding-agent/docs/codemode.md`：MCP 暴露档位与 codemode 发现预算
- `_faq_on_digested/07_pi_usage_scenarios/06_field_usage.md` C3（5.3k 裸基准参考）、`.pi/extensions/tps.ts`

## 最小例证

**例证 1（MCP 暴露档位对启动预算的差异）**：接入一个含 40 个工具的 GitHub MCP server——若设为 `"exposure": "direct"`，40 份完整参数 schema 每轮都会进入模型请求；保持默认 `"exposure": "codemode"` 且 `codemode.inlineBudget: 0` 时，系统提示只多一行命名空间摘要，脚本在需要时调 `await api("github")` 读取签名。

**例证 2（审计常驻基线）**：开启 `notices.cacheMisses` 后跑一次 `/compact`，如果压缩后基线仍远高于 7k–10k，优先检查 `direct` 暴露的 MCP 工具数量、`skills` 目录规模以及 `AGENTS.md` 行数。

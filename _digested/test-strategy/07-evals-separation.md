# 07 — 确定性回归与模型评测的分轨工程学：packages/evals 的物理隔离设计

把依赖真实 LLM 的概率性评测和确定性代码回归混进同一条 CI，结果必然是构建耗时飙升、API 抖动误报、开发者分不清红灯源于代码 Bug 还是模型波动。

- **物理分轨与三 Project 串行**：`packages/evals` 私有隔离，`docs`/`host`/`audit` 三类 `*.eval.ts` 统一 `maxWorkers: 1`、300s 超时且仅显式触发；日常 `./test.sh` 只跑其编排器的 6 份零 Token 单测。
- **低分是数据，基建故障才是断言失败**：比较型评测采用 `judgeThreshold: null`，Vitest 断言只守实验有效性（如是否读了源码、配对臂是否完整）。
- **成对容器防幸存者偏差**：`without_docs` 与 `with_docs` 基于同源 tarball 对称剔除内部包文档，只要出现任何 blocked pair 立即扣留 headline lift 并以非零码退出。

> **源码锚点**：
> - 评测包说明与脚本入口：`packages/evals/README.md`、`packages/evals/package.json`
> - 专用评测运行配置：`packages/evals/vitest.evals.config.ts`（`docs` / `host` / `audit` 三 project，单进程串行、超时 300 秒）
> - 自身确定性单测配置：`packages/evals/vitest.test.config.ts`
> - 代表性评测用例：`packages/evals/evals/codemode-tools.eval.ts`、`packages/evals/evals/documentation-audit.eval.ts`、`packages/evals/evals/extensions.docs.eval.ts`

---

## 一、软件工程中的“确定性鸿沟”

在传统软件中，测试结果是非黑即白的二值逻辑（Boolean）：要么通过，要么失败。
但在大语言模型（LLM）介入后，系统引入了**概率性与非确定性（Probabilistic Non-determinism）**：
- 相同的提示词也可能因服务端调度或采样产生微小差异；
- 模型的推理效果、文档可读性增益或工具发现效率需要用通过率、相对基线增益（Lift）、Token 用量与重复次数分布衡量，而不是单一布尔断言。

如果将“模型能力评测（Evals）”与“代码回归测试（Regression Tests）”混在同一条 CI 通道里，会导致：
- 构建耗时从秒级暴涨到数十分钟；
- 外部模型 API 抖动导致主干构建频繁翻红；
- 工程师与 Coding Agent 无法分辨红灯源于代码 Bug 还是模型波动。

Pi-mono 在架构上建立了清晰的治理边界：**确定性测试与概率性评测的物理分轨**。

---

## 二、packages/evals 的物理隔离与三 Project 架构

Pi-mono 将所有基于 `vitest-evals` 的真实模型行为评测封装在私有子包 `packages/evals`（`private: true`）中，与日常回归测试多维隔离：

```
                    ┌─────────────────────────────────────────┐
                    │               pi-mono                   │
                    └────────────────────┬────────────────────┘
                                         │
         ┌───────────────────────────────┴───────────────────────────────┐
         ▼ (日常研发与 CI 车道)                                          ▼ (按需评测车道: packages/evals)
 ┌───────────────────────────────┐                               ┌─────────────────────────────────────────┐
 │ 常规测试 (12 子包 + evals 自测)│                               │ vitest.evals.config.ts (三 Project)     │
 ├───────────────────────────────┤                               ├─────────────────────────────────────────┤
 │- 匹配: **/*.test.ts           │                               │- docs : evals/**/*.docs.eval.ts         │
 │- 模型: Faux Provider (0 Token)│                               │         (without_docs vs with_docs 容器)│
 │- 入口: ./test.sh              │                               │- host : evals/**/*.eval.ts (smoke /     │
 │- 门禁: 每次 PR 强制阻断       │                               │         codemode-tools.eval.ts)         │
 └───────────────────────────────┘                               │- audit: evals/documentation-audit.eval  │
                                                                 │- 串行 maxWorkers:1, 超时 300_000ms      │
                                                                 │- 触发: 显式提供 PI_PROVIDER / PI_MODEL  │
                                                                 └─────────────────────────────────────────┘
```

### 1. 文件后缀与三 Project 分流

查看 `packages/evals/vitest.evals.config.ts` 与 `packages/evals/package.json`，评测按目标拆分为三个独立 Vitest project，统一配置 `pool: "forks"`、`maxWorkers: 1`、`fileParallelism: false`、`testTimeout: 300_000`（防止触发模型并发限流并容忍长推理）：

```typescript
// 选自 packages/evals/vitest.evals.config.ts
const evalConfig = defineConfig({
  test: {
    watch: false,
    passWithNoTests: false,
    pool: "forks",
    maxWorkers: 1,
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: { name: "docs", include: ["evals/**/*.docs.eval.ts"], testTimeout: 300_000, hookTimeout: 300_000 },
      },
      {
        extends: true,
        test: {
          name: "host",
          include: ["evals/**/*.eval.ts"],
          exclude: ["evals/**/*.docs.eval.ts", "evals/documentation-audit.eval.ts"],
          testTimeout: 300_000,
          hookTimeout: 300_000,
        },
      },
      {
        extends: true,
        test: { name: "audit", include: ["evals/documentation-audit.eval.ts"], testTimeout: 300_000, hookTimeout: 300_000 },
      },
    ],
  },
});
```

### 2. 三类核心评测场景

1. **文档增益配对对比（`npm run eval:docs`，`*.docs.eval.ts`）**：
   测量 Pi 官方文档是否真正提升了 Agent 完成真实任务的能力（涵盖 `extensions.docs.eval.ts`、`custom-provider.docs.eval.ts`、`models.docs.eval.ts`、`openai-provider.docs.eval.ts`、`prompt-templates.docs.eval.ts`、`tui.docs.eval.ts`）。
   由 `packages/evals/src/cli.ts`、`docker.ts`、`plan.ts`、`report.ts` 编排成对的隔离 Docker 实验：
   - **双镜像构建**：临时挂载仓库，使用仓库真实消费者打包机制构建本地 workspace tarball，产出 **`without_docs`**（剥离 `coding-agent` 的 `README.md`、`CHANGELOG.md`、`docs/`、`examples/` 并移除默认系统提示词中的文档路由段）与 **`with_docs`**（保留文档与完整默认提示词）两份镜像，同时对称移除内部依赖包的文档与源码防止替代信息泄漏；
   - **严格对照与权限降级**：校验两镜像发现完全一致的用例集；按 `(case, variant, model, runNumber)` 预生成完整计划，并按重复次数交替执行顺序消除顺序偏差；每个 arm 在全新容器中以非特权 UID 运行（eval 定义、评分器、夹具与 Vitest 配置为 root-owned 不可读）；默认仅暴露 `read`/`write`/`edit`/`grep`/`find`/`ls`，不暴露 shell 或网页搜索；
   - **严谨统计报告**：所有产物落盘 `.eval/<timestamp>_<id>/`（`protocol.json`、`expected-runs.json`、`observations.jsonl`、`tasks/*/vitest.json`、`<variant>/sessions/*/session.jsonl`、`report.json`/`report.txt`）。仅当成对两个 arm 均产出一个有效分数时才计入 pass-rate lift；**只要集合中存在缺失、重复、跳过、未评分或报错的 blocked pair，报告立即扣留 headline lift 并以非零码退出**。
2. **工具挂载方案对比（`evals/codemode-tools.eval.ts`，`host` project）**：
   在包含 11 个无关干扰命名空间（`crm`/`mail`/`github`/`linear` 等）的环境中，将同一账单统计任务（需分页拉取、按 slug 寻址账户、金额为整数分）分别在两种工具挂载方式下评测——**`codemode` 配合 `api()` 发现** vs **`tool_search`**，外加第三个变体（将分页与 slug 契约从工具描述移入参数描述），输出正确率与会话 Token 用量供横向比较。
3. **文档与实现一致性审计（`npm run eval:audit`，`evals/documentation-audit.eval.ts`）**：
   自动枚举 `packages/coding-agent/docs/**/*.md` 全部文档页面，为模型开放只读工具（`read`/`grep`/`find`/`ls`）与带 JSON Schema 约束采样的 `submit_documentation_audit` 工具，要求其对照真实源码路径追踪运行态行为并提交 `match` / `mismatch` / `inconclusive` 结构化裁决，同时用 Vitest 断言模型确实读取了目标文档页与 `packages/coding-agent/src/` 下源码。

### 3. “自举”确定性单测（`vitest.test.config.ts`）

`packages/evals` 自身编排器（`plan.ts`、`report.ts`、`docker.ts`、`cli.ts`）的质量由确定性单测守护：

```json
"test": "vitest run --config vitest.test.config.ts"
```

在常规 `./test.sh` 与 CI 的 `other` 分片中，运行的正是这 6 份零网络、零 Token 的确定性单测，而绝不会触发任何 `*.eval.ts`。

---

## 三、确定性回归与模型评测对照表

| 维度 | 常规代码回归测试（Unit / Harness） | 模型能力评测（`packages/evals`） |
|---|---|---|
| **核心标的** | **代码契约（Contract）**：接口、状态机、恢复与工具分发 | **模型效果与提示/文档增益**：任务解决率、文档 Lift、工具方案 Token 效率 |
| **判定标准** | **布尔断言**：`expect(status).toBe(0)` | **配对统计与结构化裁决**：`judgeThreshold: null`（低分是数据而非基建故障）、重复运行观察稳定性 |
| **执行频率** | **高频**：每次修改与每个 PR 必跑（秒级） | **按需 / 周期**：文档改版、工具装载演进或新模型评估时显式触发 |
| **网络与成本** | **100% 离线，0 费用**（Faux Provider） | **在线调用真实模型 API，按 Token 计费** |
| **CI 门禁约束** | **阻断门（Blocker）**：单测或 check 失败禁止合并 | **独立评估车道**：不阻塞日常代码修复 PR；仅自身编排单测进日常 CI |

---

## 四、架构启示

1. **低分是数据，基建故障才是断言失败**：
   `packages/evals/README.md` 明确规定比较型评测使用 `judgeThreshold: null`——模型答错记录为观测数据，而 Vitest 断言留给破坏实验有效性的不变量（例如被测容器未读取源码、配对臂缺失、镜像 allowlist 校验失败）。
2. **用配对容器控制变量，用阻断口径杜绝幸存者偏差**：
   `without_docs` 与 `with_docs` 同源 tarball、对称剔除内部包文档、任何 blocked pair 即扣留汇总 lift，避免了评测报告因跳过报错样本而虚高。

# 三大语料可读性与 SVG 配图规范

本规范适用于 `_digested`、`_faq_on_digested` 与 `_pi_extension_agent_ready_development` 的图文升级（P0–P5）。目标是让专业工程师**先产生共鸣、15 秒看懂骨架、再按需潜入硬核细节**，同时**零事实删减、零锚点丢失**。

## 1. 四层阅读节奏（正文模板）

每篇活体核心章节按自上而下四层组织：

1. **共鸣开场（3–5 行）**：不写百科定义，直接点出真实工程两难或反直觉现象（禁用低幼拟人比喻与情绪化感叹）。
2. **主图 SVG（首屏 30 行内）**：一图只讲一个心智模型，读者只看标题 + 图即可复述本章骨架。
3. **3–5 条核心判断 / 边界**：浓缩最容易误解的事实与“什么时候失效”，作为进入深水区前的缓冲。
4. **深水区（硬核参考，平铺后置）**：保留 100% 既有源码锚点、状态边界、完整表格、代码示例与 `<!-- archive -->` 版本史，不删除任何技术细节；优先平铺（保障 `Ctrl+F` 与 grep 可检索），不在正文中埋藏核心事实进 `<details>`。

黄金样板：

- `_digested/agent/02-Runtime/2.1_The_Loop.md` + `figures/dual-loop.svg`
- `_digested/architecture-next/apps-roam.md` + `figures/p4-process-topology.svg` + `figures/p4-things-write-pipeline.svg`
- `_faq_on_digested/01_model_switching/answer.md` + `figures/model-switch-and-persist.svg`

## 2. 统一 SVG 技术与视觉规范

- **根元素与无障碍**：
  - 显式声明 `width`、`height`、`viewBox`（默认宽 `1120` px，`rx="12"` 画布底色 `#f8fafc`）。
  - 必带 `role="img" aria-labelledby="title desc"`、`<title id="title">` 与 `<desc id="desc">`。
  - 字体栈：`PingFang SC, Noto Sans SC, Hiragino Sans GB, system-ui, -apple-system, sans-serif`。
- **字号下限与留白**：
  - 主标题 `22–24px` bold (`#0f172a`)；副标题 `13–13.5px` (`#475569`)。
  - 卡片标题 `13.5–15px` bold；正文 `11.5–12.5px`；箭头标注 `10–11.5px`。
  - 禁止在 SVG 内塞大段代码、整张表格或行号；核心节点控制在 **12–16 个以内**。
- **语义四色盘**：
  - **Slate / Blue**（主链路 / 核心实体）：`#0284c7` / `#0369a1` / 浅底 `#edf5ff` / 深灰 `#1e293b`、`#475569`、`#cbd5e1`
  - **Teal**（状态 / 正确机制 / 隔离 / 热重载）：`#0f766e` / `#115e59` / 浅底 `#f0fdfa`
  - **Red**（风险 / 边界 / 硬退出 / 禁区）：`#dc2626` / `#991b1b` / 浅底 `#fef2f2`
  - **Amber / Violet**（决策点 / 异步钩子 / 沙箱线程）：Amber `#b45309` / `#92400e` / 浅底 `#fffbeb`；Violet `#6d28d9` / 浅底 `#f5f3ff`

## 3. 验收铁律

1. **视觉必检**：每张新增/修改 SVG 必须执行 `rsvg-convert -w 1120 <in.svg> -o <out.png>` 并用 `read_file` 人工复核，确认**零文字出框、零线条压字、零重叠、留白均衡**。
2. **门禁必绿**：修改后依次运行：
   - `node _digested/_evidence/tools/verify-all-corpora.mjs --repo .`
   - `node _digested/_evidence/tools/check-prose.mjs --include-digested --repo .`
   - 三套 `verify-evidence.mjs`
   - `_pi_extension_agent_ready_development/verify.mjs`（改动该目录时）
3. **禁止装饰性废图**：纯短清单/单一配置字段页不做无信息增量的方框箭头图，只需用「共鸣开场 + 短结论 + 后置参考表」改善阅读节奏。

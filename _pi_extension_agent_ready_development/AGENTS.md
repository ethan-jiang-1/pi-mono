# AGENTS.md — `_pi_extension_agent_ready_development` 语料约束

本文件约束进入 `_pi_extension_agent_ready_development/` 维护或扩展语料的人类作者与 agent。

## 四卷互斥定位（禁止跨卷混写）

| 卷目录 | 目标读者与职责 | 准入条件 | 禁止混入 |
|---|---|---|---|
| `01-agent-era-engineering/` | 想理解 agent 时代开发方法论与通用落地路径的读者 | 抽离了具体框架的通用工程判断、传统 vs agent 时代对照、证据限度、最小试跑路线、runtime 技术判断，以及显式隔离的外部社区/KOL/实证对照层（`09` 页） | 不写成 Pi 扩展 API 教程（归卷二），不逐条罗列主仓 workflow 参数（归卷四） |
| `02-extension-development/` | 独立 Pi 扩展与 package 仓的 owner 与 agent | 独立仓开发直接使用的变更路径、完成度阶梯、术语、`ExtensionAPI` 扩展点地图与 12 包/5 host peerDep 分类 | 不把主仓贡献门禁（`lgtm`、lockstep、`APPROVED_CONTRIBUTORS`）写成外部仓义务 |
| `03-repo-harness/` | 研究「仓库本身如何成为 agent 的工作台」的读者 | pi-mono 仓库自身的 `AGENTS.md`、`.pi/prompts/`、`.pi/skills/`、会话 JSONL 与 `/ir`、范围与 entry-graph 成本合同 | 不再放扩展点地图或 monorepo 依赖面（已归入卷二） |
| `04-sdlc-reference/` | 查证 pi-mono 主仓研发流程精确条件、状态与例外的读者 | 按事实核对的门禁、CI 诊断、check 链、CI 矩阵、测试分层、评审分工、发布与恢复、适用边界 | 严禁不加标注地把「主仓要求」写成「扩展仓必须遵守的 Pi 规范」 |

## 证据、正文卫生与基线纪律

1. **单一基线声明与外部层隔离**：基线 tag 只在根 `README.md`、各卷 `README.md`、`_evidence/corpus.json` 与 `_coverage/` 声明；各编号正文页不放当前基线 banner，不放 `#L<number>` 源码行号锚点，也不在正文中裸写外部 GitHub tag URL（通过 `../_evidence/render.md#e###` 或说明性文字指向台账，使 `check-prose.mjs` 保持 0 违规）。卷一 `09` 页作为显式隔离的外部视角层，以结构化纯文本来源索引表记录公开外部出处，不写入 `_evidence/claims.json`，也不引入未钉版外链。
2. **四类陈述区分**：必要时明确区分**运行时事实**、**主仓要求**、**扩展仓建议**与**仓库自定**。
3. **事实唯一归属**：同一张机制清单（例如 12 个包、7 个 prompt、5 个 skill、check 14 步、entry-graph 预算表）只在一个权威页维护，其它卷只写结论摘要与相对链接。
4. **SVG 图示纪律**：每张 SVG 必须具备 `width`、`height`、`viewBox`、`role="img"`、`<title>` 与 `<desc>`，必须放进所属卷的 `figures/` 目录并在对应正文被引用；任何新增或修改过的 SVG 必须用 `rsvg-convert` 渲染为 PNG 并经视觉检查确认无文字溢出、重叠或截断。

## 每次修改后的必跑验证

```sh
node _pi_extension_agent_ready_development/verify.mjs
node _pi_extension_agent_ready_development/verify.test.mjs
node _digested/_evidence/tools/verify-evidence.mjs --corpus _pi_extension_agent_ready_development --repo .
node _digested/_evidence/tools/check-prose.mjs --repo .
```

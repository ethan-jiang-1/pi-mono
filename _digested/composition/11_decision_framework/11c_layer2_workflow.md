# 11c. 层 2：固定工作流——prompt template

把每周重复的审查、发布、分析步骤写在 `AGENTS.md` 会每会话白付 token；每次临场口头描述又容易漏项和增加决策延迟。Layer 2 解决的就是**把“第三次说同样的话”低成本沉淀为按需触发的 `/命令`**。

- **频率门槛是每周至少一次、初始指令稳定**：一次性任务直接对话里说，不必过早模板化。
- **优先让 Pi 自扩展生成**：第三次重复时直接让 agent 写成 `.pi/prompts/<name>.md`，稳定后再决定是否提升到全局层。
- **启动零成本，仅调用时付费**：省掉的不仅是打字时间，更是每次“还要不要查这一项”的决策疲劳。

## 什么时候加

**加**：你有一类固定步骤的任务每周至少做一次。每次做时给 agent 的初始指令基本一样。
**不加**：做一次就不做了。任务步骤每次都不一样。

## "写成 prompt template"还是"直接在对话里说"的选择

| 使用频率 | 建议 |
|---------|------|
| 第一次 | 对话里直接说 |
| 第二次 | 还是对话里说（但注意 agent 可能还记得上一条流程） |
| 第三次 | 让 pi 自己写 prompt template |
| 第四次 + | 已经在用 prompt template 了，稳定后考虑是否移到全局层 |

## 典型的工作流 checklist

哪些工作流值得写成 prompt？

- 代码审查（"按 Good/Bad/Ugly/Tests 格式输出"）
- Issue 分析（"先读所有相关代码，不信任 issue 里的分析"）
- Changelog 审计（"列出所有 commit，逐条对 changelog"）
- 端到端收尾（"验证→changelog→commit→push→close issue"）
- 批量文件操作（"对指定目录每个文件做同一件事"）
- 信息提取（"从这个文档提取 action items 输出 Markdown"）

## 锚点

- `6_prompt_templates.md`（prompt template 设计的完整分析）
- `_faq_on_digested/07_pi_usage_scenarios/02_scenario_playbook.md` A4（第二遍就沉淀的社区经验）

## 最小例证

**例证**：每周要审 3+ 个 PR。每次说"审一下这个 PR，按 What/Good/Bad/Ugly/Tests 输出"。写一个 `pr.md` 把 5 段输出格式固定下来。现在是 `/pr <URL>` 就够了。省掉的不是打字的 30 秒——是省了你每次思考"还要不要查 changelog"的 30 秒决策延迟。
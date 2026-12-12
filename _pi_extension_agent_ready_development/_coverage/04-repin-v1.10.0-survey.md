# re-pin v1.9.0 / v1.10.0 勘察（0022 轮，未执行 re-pin）

**基线不变**：`v1.8.0`（`867444aa6`）。本页只做盲跑勘察，回答「如果把基线推到上游更新的 release，要重做多少证据」，不修改正文、`corpus.json` 与 `verify.mjs` 的 `BASELINE_TAG`。

## 机械勘察

命令（对当前语料只读，不改任何文件）：

```sh
node _digested/_evidence/tools/verify-evidence.mjs --corpus _pi_extension_agent_ready_development --repo . --tag v1.10.0
```

| 项 | 结果 |
|---|---|
| 台账 | 145 条 / 430 源 |
| 对 `v1.9.0` 盲跑 | 51 stale 源 / 11 条 claim |
| 对 `v1.9.1` 盲跑 | 51 stale 源 / 11 条 claim |
| 对 `v1.10.0` 盲跑 | 53 stale 源 / 12 条 claim |
| stale claim（v1.9.0） | E084、E129、E130、E132、E133、E135、E137、E138、E139、E140 |
| stale claim（v1.10.0） | 以上 10 条 + E042 |
| stale 源按路径（v1.10.0） | `apps/p4/docs/process.md` 40、`apps/p4/docs/testing.md` 4、`test.sh` 2、`packages/coding-agent/docs/extensions.md` 2、`apps/p4/docs/things-decisions.md` 2、`apps/p4/docs/names.md` 2、`apps/p4/docs/chord-practices.md` 1 |
| stale 源按卷（v1.10.0） | 卷一 49、卷四 2、卷二 2 |

## 结构性发现

1. **卷一的证据基座是 tag-local 的。** `apps/p4/docs/` 在 `v1.9.0` 起被重组：`chord-practices.md` 与 `kind-pattern.md` 删除，新增 `apps.md`、`base.md`、`data.md`、`developing.md`、`harness.md`、`page.md`、`plugins.md`、`sessions.md`、`things.md`；`process.md` 从 `# Doing a package` 重写为 `# How we work`。卷一 02–05 的 9 条 claim（E129、E130、E132、E133、E135、E137、E138、E139、E140）在 `v1.9.0` 起全部 stale。
2. **核心文档稳定。** 新增的 runtime 技术判断页（E141–E146）在 `v1.10.0` 全部通过；`how-pi-works.md`、`compaction.md`、`tui.md`、`packages/ai/README.md`、`security.md` 的引文未失效。
3. **两处核心漂移。** E084（`extensions.md` 的 namespace 句）与 E042（`test.sh` 的 `env -i` 句）在 `v1.10.0` 失效。

## 结论与建议

- re-pin 不是「换链接」：卷一 02–05 的证据必须重做，并且要先判断 p4 流程在新文档里的对应物（`developing.md`、`base.md` 等）。
- 若 re-pin，卷二扩展点地图与卷四测试分层各需修一处引文。
- 在没有 re-pin 决定之前，正文继续钉 `v1.8.0`；本轮只在卷一 06 页补一条限度，说明卷一的证据基座会随上游重组整体失效。

## 未处理

- 不执行 re-pin；不改 `corpus.json`、`verify.mjs` 的 `BASELINE_TAG` 与任何正文页。
- 本页不给 p4 新文档的逐条对应关系；那属于真正 re-pin 轮的内容层复核。

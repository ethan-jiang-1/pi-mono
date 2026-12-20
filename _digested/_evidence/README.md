# 证据台账与门禁工具（共享层）

`_digested/_evidence/` 存放 `_digested/` 的证据台账、从固定 release tag 自动提取的机器真相表，以及**三套语料共享的校验工具链**。目的：把“论断”与“源码坐标”分开，并用自动化门禁防止空绿、断链、死路径与图示漂移。

## 结构

```text
_digested/_evidence/
  corpus.json                 # _digested 基线：repo / tag / commit
  claims.json                 # _digested 证据台账（entries[]）
  render.md                   # _digested 生成的证据附录（由 render-evidence.mjs 生成）
  repo-facts.v1.10.0.json     # 由 extract-repo-facts.mjs 从 tag 自动提取的仓内硬事实真相表
  PLAN.md                     # 台账演进与常设规则
  tools/
    extract-repo-facts.mjs    # 从 git ls-tree/git show <tag> 提取 repo-facts.<tag>.json
    verify-evidence.mjs       # 对 tag 校验 path / locator / quote（含防空绿退化 locator 守卫）
    verify-all-corpora.mjs    # 跨三语料统一门禁（相对链接、#anchor、现役死路径、91 张 SVG、禁用误述）
    check-prose.mjs           # 正文卫生守卫（禁 #L、裸 :NNN 行号、页内当前基线横幅；支持 --include-digested）
    render-evidence.mjs       # 从各语料 claims.json 生成对应 <corpus>/_evidence/render.md
    migrate-anchors.mjs       # 把页面里的 #L 链接转成候选条目草稿
    auto-migrate-faq.mjs      # FAQ 迁移辅助脚本
```

三套语料各自维护独立的 `<corpus>/_evidence/{corpus.json,claims.json,render.md}`（其中 `_pi_extension_agent_ready_development/` 承诺整目录可独立拷走，自带零依赖 `verify.mjs` / `verify.test.mjs`）。

## 条目格式

```json
{
  "id": "E012",
  "page": "12_pi_philosophy/sdlc_evidence.md",
  "claim": "发布脚本先 pin 最新模型目录再构建",
  "checkedAt": "v1.10.0",
  "sources": [
    {
      "path": "scripts/release.mjs",
      "locator": { "kind": "symbol", "value": "pinAndBuildWithNewestModelCatalog" },
      "quote": "…",
      "hintLine": 97,
      "volatility": "high"
    }
  ]
}
```

- `locator.kind`：`heading`（Markdown 小节标题包含）、`symbol`（源码子串）、`text`（任意子串）、`regex`、`pin`（JSON 依赖版本号键）；`expect: "absent"` 表示该路径在该 tag 已删除。
- **防空绿守卫**：`verify-evidence.mjs` 拒绝退化 locator（如 `return;`、`build-check:`、`on:` 等极短或无语义关键字而无实质引文的条目），防止坐标漂移时出现“脚本通过但引文错位”。
- 机器不使用 `hintLine`，它只给人读。

## 正文写法

- 进台账的页面一句或一段一个标记：`[E012](../_evidence/render.md#e012)`。
- 不写 `#L`、不写裸 `:NNN` 行号、不在页首写当前基线横幅；历史演进放文末 `## 版本史`（`<!-- archive -->`），时间点冻结研究标 `<!-- snapshot -->`。

## 校验

```sh
node _digested/_evidence/tools/verify-evidence.mjs --corpus _digested --repo .
node _digested/_evidence/tools/verify-evidence.mjs --corpus _faq_on_digested --repo .
node _digested/_evidence/tools/verify-evidence.mjs --corpus _pi_extension_agent_ready_development --repo .
node _digested/_evidence/tools/check-prose.mjs --include-digested --repo .
node _digested/_evidence/tools/verify-all-corpora.mjs --repo .
node _pi_extension_agent_ready_development/verify.mjs
node _pi_extension_agent_ready_development/verify.test.mjs
```

## 升级基线的步骤

1. 合并目标 release tag，运行 `node _digested/_evidence/tools/extract-repo-facts.mjs --tag <tag> --repo .` 刷新仓内机器真相表。
2. 更新三份 `corpus.json` 的 `baseline` 与 `_pi_extension_agent_ready_development/verify.mjs` 的 `BASELINE_TAG`。
3. 跑三语料 `verify-evidence.mjs`、`verify-all-corpora.mjs`、`check-prose.mjs --include-digested`、`verify.mjs`：逐项修台账、重写失效正文并重绘过期 SVG（须经 `rsvg-convert` PNG 目检）。
4. 跑 `render-evidence.mjs` 重生成三份 `render.md`，复跑全套门禁至全部 exit 0。

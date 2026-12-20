# 证据附录（生成物）

由 `_evidence/claims.json` 生成，基线 `v1.10.0`。**不要手改**；改台账后重新运行：

```sh
node _digested/_evidence/tools/render-evidence.mjs --corpus <语料目录>
```

正文的 `[E###]` 指向本文件的对应标题。每条记录给出符号/小节定位、原文引文与核验版本；
行号仅作为人读提示，机器校验不使用行号。

## 03-repo-harness/01-agent-entry-rules.md

### E001

agent 必须从仓库根运行，才会自动拾取 AGENTS.md 并遵守其规则

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `The One Rule`，提示行 19

  ```text
  If you use an agent, run it from the `pi` root directory so it picks up `AGENTS.md` automatically. Your agent must follow the rules and guidelines in that file.
  ```

核验：`v1.10.0`

### E002

提问先答后改；散文直接、简洁、无套话

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Conversational Style`，提示行 8

  ```text
  - Technical prose only, be direct
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Conversational Style`，提示行 12

  ```text
  - When the user asks a question, answer it first before making edits or running implementation commands.
  ```

核验：`v1.10.0`

### E003

改代码后跑 npm run check，全量输出、不允许只截尾；check 不跑测试

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Commands`，提示行 32

  ```text
  - After code changes (not docs): `npm run check` (full output, no tail). Fix all errors, warnings, and infos before committing. Does not run tests.
  ```

核验：`v1.10.0`

### E004

未经用户请求不得运行 npm test；需要构建产物（dist/）时可以运行 npm run build，但不得用它做类型检查——类型检查是 npm run check

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Run `npm run build` whenever something needs built output (`dist/`): tests or benchmarks that import built packages, Durable's workerd sui`，提示行 55

  ```text
  - Run `npm run build` whenever something needs built output (`dist/`): tests or benchmarks that import built packages, Durable's workerd suite. The full suites of Chord and Durable need it: Chord's tests that start Node processes or bundle with esbuild load workspace packages from `dist/` (the rest run from source by its vitest config), and Durable imports pi-ai's `utils/*`, which have no source export. Never use it to type check or lint: that is `npm run check`, the preferred check.
  ```

核验：`v1.10.0`

### E005

不得直接跑全量 vitest（含 e2e）；非 e2e 用 ./test.sh，或从包根跑单文件

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Never run the full vitest suite directly: it includes e2e tests that activate when endpoint/auth env vars are present. For all non-e2e tes`，提示行 57

  ```text
  - Never run the full vitest suite directly: it includes e2e tests that activate when endpoint/auth env vars are present. For all non-e2e tests, run `./test.sh` from the repo root. It runs `packages/*` only. Otherwise run specific tests from the package root:
  ```

核验：`v1.10.0`

### E006

coding-agent test/suite 必须用 test/suite/harness.ts + faux provider，禁止真实 key

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Commands`，提示行 38

  ```text
  - For `packages/coding-agent/test/suite/`, use `test/suite/harness.ts` + the faux provider. No real provider APIs, keys, or paid tokens.
  ```

核验：`v1.10.0`

### E007

修 issue 的回归测试旁必须写 issue 号注释

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Commands`，提示行 39

  ```text
  - When regressions tests for fixing a github issue, add a comment with the github issue number next to the test.
  ```

核验：`v1.10.0`

### E008

临时脚本写入 /tmp 文件再跑，不内嵌多行脚本

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Commands`，提示行 40

  ```text
  - For ad-hoc scripts, `write` them to a temp file (e.g. `/tmp`), run, edit if needed, remove when done. Don't embed multi-line scripts in `bash` commands.
  ```

核验：`v1.10.0`

### E009

直接 registry 依赖（含内部 workspace 包）必须精确版本

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Dependency and Install Security`，提示行 45

  ```text
  - Treat npm dep and lockfile changes as reviewed code. Direct registry deps, including internal workspace deps, stay pinned to exact versions.
  ```

核验：`v1.10.0`

### E010

本地用 npm install --ignore-scripts 水合，CI 用 npm ci；不得擅自跑 lifecycle 脚本

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Dependency and Install Security`，提示行 47

  ```text
  - Hydrate/update locally with `npm install --ignore-scripts`; clean/CI-style with `npm ci --ignore-scripts`. Don't run lifecycle scripts unless the user asks.
  ```

核验：`v1.10.0`

### E011

带安装脚本的新依赖须评审并进显式 allowlist；lockfile 提交被 pre-commit 拦截

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Dependency and Install Security`，提示行 49

  ```text
  - If `packages/coding-agent/install-lock/` needs regen, run `node scripts/generate-coding-agent-install-lock.mjs` (verify with `--check` or `npm run check`). New deps with lifecycle scripts require review and an explicit allowlist entry in that script; never add one silently.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Dependency and Install Security`，提示行 50

  ```text
  - Pre-commit blocks lockfile commits unless `PI_ALLOW_LOCKFILE_CHANGE=1`. Don't bypass unless the user wants the lockfile change committed.
  ```

核验：`v1.10.0`

### E012

除非用户要求，否则不提交

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 41

  ```text
  - Never commit unless the user asks.
  ```

核验：`v1.10.0`

### E013

只提交本次自己改的文件；显式暂存路径，禁止 git add -A/.

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 58

  ```text
  - Only commit files YOU changed in THIS session.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 59

  ```text
  - Stage explicit paths (`git add <path1> <path2>`); never `git add -A` / `git add .`.
  ```

核验：`v1.10.0`

### E014

禁止 reset --hard、checkout .、clean -fd、stash 与 --no-verify；永不 force push

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 66

  ```text
  - `git reset --hard`, `git checkout .`, `git clean -fd`, `git stash`, `git add -A`, `git add .`, `git commit --no-verify`.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 72

  ```text
  - Never force push.
  ```

核验：`v1.10.0`

### E015

commit message 格式固定为 {feat,fix,docs}[(scope)]: <message>

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Git`，提示行 62

  ```text
  - Message format: `{feat,fix,docs}[(ai,tui,agent,coding-agent)]: <commit message> (optionally multiple lines)`. Message is informative and concise.
  ```

核验：`v1.10.0`

### E016

pi 的核保持最小；不属于核的功能应做成扩展，膨胀核的 PR 会被拒

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Philosophy`，提示行 7

  ```text
  First things first: **pi's core is minimal**.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Philosophy`，提示行 9

  ```text
  If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.
  ```

核验：`v1.10.0`

### E017

提交者必须理解自己的代码；不理解而提交 AI 产物会被关闭

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `The One Rule`，提示行 15

  ```text
  **You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `The One Rule`，提示行 17

  ```text
  Using AI to write code is fine. Submitting AI-generated slop without understanding it is not.
  ```

核验：`v1.10.0`

### E018

新贡献者的 issue 与 PR 默认自动关闭

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Contribution Gate`，提示行 23

  ```text
  All issues and PRs from new contributors are auto-closed by default.
  ```

核验：`v1.10.0`

### E019

lgtmi/lgtm 解锁贡献资格，命令须在回复开头或结尾；只有 lgtm 允许开 PR

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Contribution Gate`，提示行 31

  ```text
  - `lgtmi`: your future issues will not be auto-closed
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Contribution Gate`，提示行 32

  ```text
  - `lgtm`: your future issues and PRs will not be auto-closed
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Contribution Gate`，提示行 34

  ```text
  The command must be at the start of the reply (optionally after one or more `@username` mentions) or at the end. `lgtmi` does not grant rights to submit PRs. Only `lgtm` grants rights to submit PRs.
  ```

核验：`v1.10.0`

### E020

开 PR 前必须已获 lgtm；npm run check 与 ./test.sh 都必须通过

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Before Submitting a PR`，提示行 58

  ```text
  Do not open a PR unless you have already been approved by a maintainer using `lgtm` in the command position described above.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Before Submitting a PR`，提示行 63

  ```text
  npm run check
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Before Submitting a PR`，提示行 67

  ```text
  Both must pass.
  ```

核验：`v1.10.0`

### E021

贡献者不得改 CHANGELOG.md，条目由维护者添加

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — heading: `Before Submitting a PR`，提示行 69

  ```text
  Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.
  ```

核验：`v1.10.0`

### E022

模型目录定义在 packages/ai/catalog/，不得直接改 models.generated.ts；生成数据目录被 gitignore，不得暂存

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Code Quality`，提示行 28

  ```text
  - Never modify `packages/ai/src/models.generated.ts` directly; update the catalog definitions in `packages/ai/catalog/` instead (see its README), then regenerate. Including the resulting `models.generated.ts` diff is always OK, even if regeneration includes unrelated upstream model metadata changes. The generated model data in `packages/ai/src/providers/data/` is gitignored: never stage it, and don't look for it in git history.
  ```

核验：`v1.10.0`

## 04-sdlc-reference/07-release-and-recovery.md

### E023

lockstep 版本：所有公开包同一版本、一起发布；sync-versions 与 publish 各断言一次

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `**Lockstep versioning**: all packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.`，提示行 10

  ```text
  **Lockstep versioning**: all packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.
  ```

- [`scripts/sync-versions.js`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/sync-versions.js) — text: `const versions = new Set(publishedPackages.map((pkg) => pkg.data.version));`

  ```text
  const versions = new Set(publishedPackages.map((pkg) => pkg.data.version)); if (versions.size > 1) { 	console.error("\nERROR: Not all non-private packages have the same version."); 	console.error("Expected lockstep versioning. Run one of:");
  ```

- [`scripts/publish.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish.mjs) — text: `const versions = ［...new Set(packages.map((pkg) => pkg.version))］;`

  ```text
  const versions = [...new Set(packages.map((pkg) => pkg.version))]; if (versions.length !== 1) throw new Error(`Publish packages are not lockstep versioned: ${versions.join(", ")}`);
  ```

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `"version:patch": "npm version patch --workspace packages --no-git-tag-version --no-workspaces-update && node scripts/sync-versions.js && npm`

  ```text
  "version:patch": "npm version patch --workspace packages --no-git-tag-version --no-workspaces-update && node scripts/sync-versions.js && npm install --package-lock-only --ignore-scripts",
  ```

核验：`v1.10.0`

### E024

两类共三个发布入口：本地预演含 release:local（coding-agent 仓外 tarball smoke）与 release:p4:local（p4 仓外隔离安装、校验 pi-env 全平台 daemon 并跑 release 测试）；真实发布通过 PI_ALLOW_LOCKFILE_CHANGE=1 与 npm_config_min_release_age=0 跑 release:patch/minor 并推 main 与 tag

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `"release:p4:local": "node --disable-warning=ExperimentalWarning apps/p4/scripts/release-local.ts",`，提示行 50

  ```text
  "release:local": "node scripts/local-release.mjs", 		"release:p4:local": "node --disable-warning=ExperimentalWarning apps/p4/scripts/release-local.ts",
  ```

- [`scripts/local-release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/local-release.mjs) — text: `Builds and packs the publishable packages, then installs the tarballs into`

  ```text
  Builds and packs the publishable packages, then installs the tarballs into isolated directories outside the repository for local release testing.
  ```

- [`apps/p4/scripts/release-local.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/scripts/release-local.ts) — text: `Usage: npm run release:p4:local -- --out <dir> ［--force］ ［--skip-test］ ［--bench］`，提示行 21

  ```text
  const USAGE = `Usage: npm run release:p4:local -- --out <dir> [--force] [--skip-test] [--bench]    --out <dir>   Where the release goes, outside the repository: tarballs/, install/ (an isolated npm install of                 p4's tarball) and p4 (a link to the installed command)   --force       Replace the release a previous run left in <dir>   --skip-test   Do not run the release test against the install   --bench       Run bench/skeleton.ts and bench/harness.ts (the worker's 55 MiB memory test) against the install                 afterwards`;
  ```

- [`apps/p4/scripts/release-local.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/scripts/release-local.ts) — text: `pi-env's package carries every system's daemon in `packages/env/bin/`,`，提示行 7

  ```text
  pi-env's package carries every system's daemon in `packages/env/bin/`, // prebuilt and put there before (a released p4 deploys them over SSH): without all of them, each a regular file with // the execute mode, it refuses before it touches the output directory or builds anything, and it checks pi-env's // tarball for them again.
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `PI_ALLOW_LOCKFILE_CHANGE=1 npm_config_min_release_age=0 npm run release:patch`

  ```text
  3. **Run the release script**:    '''bash    PI_ALLOW_LOCKFILE_CHANGE=1 npm_config_min_release_age=0 npm run release:patch    # fixes + additions    PI_ALLOW_LOCKFILE_CHANGE=1 npm_config_min_release_age=0 npm run release:minor    # breaking changes    '''
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `Use `npm_config_min_release_age=0` only for the release command.`

  ```text
  Use `npm_config_min_release_age=0` only for the release command. The repo's normal npm age gate can otherwise block the release lockfile refresh when the current workspace package version was published recently. Review any lockfile or install lock diffs the release creates before push.
  ```

核验：`v1.10.0`

### E025

发布前：先审 changelog（/cl）、仓外本地 Node/Bun smoke、再跑发布脚本；发布后在 Mac 上更新 p4-mac 的 pi-env daemon pin

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `1. **Update CHANGELOGs**: ask the user whether they ran the `/cl` prompt on the latest commit on `main`. If not, they must run `/cl` first to audit and update each package's `［Unreleased］` section before releasing.`，提示行 12

  ```text
  1. **Update CHANGELOGs**: ask the user whether they ran the `/cl` prompt on the latest commit on `main`. If not, they must run `/cl` first to audit and update each package's `[Unreleased]` section before releasing.
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `2. **Local smoke test**: build an unpublished release and smoke test from outside the repo (so it can't resolve workspace files):`，提示行 14

  ```text
  2. **Local smoke test**: build an unpublished release and smoke test from outside the repo (so it can't resolve workspace files):
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `Once `@earendil-works/pi-env@X.Y.Z` is on npm, move the macOS app's pi-env daemon pins to it`

  ```text
  Once `@earendil-works/pi-env@X.Y.Z` is on npm, move the macOS app's pi-env daemon pins to it, so p4-mac packages the new daemons: on a Mac, follow the header of `apps/p4-mac/scripts/pi-env-daemons.txt` (`npm pack`, then `scripts/pi-env-daemons.sh` on the unpacked package, under a `version X.Y.Z` line), commit `fix(p4-mac): pi-env's daemons pinned to X.Y.Z` and push. Until then p4-mac keeps packaging the previous release's daemons; nothing fails.
  ```

核验：`v1.10.0`

### E026

release.mjs 的十步：npm 11+ 与干净工作树 → npm 注册校验与 Nix 模型目录 pin+离线构建 → bump/刷新 lockfile → 更新 changelog → 重生成产物 → check/build:offline/test.sh（可用 PI_RELEASE_SKIP_TESTS=1 跳过）/check:package-install → commit+tag → 插入下周期 [Unreleased] → commit → push main 与 tag

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `* 1. Check the npm version and for uncommitted changes`，提示行 10

  ```text
  * 1. Check the npm version and for uncommitted changes  * 2. Verify every public workspace package is registered on npm,  *    pin the newest model catalog for Nix, and build with it  * 3. Bump version via npm run version:xxx or set an explicit version  * 4. Update CHANGELOG.md files: [Unreleased] -> [version] - date  * 5. Regenerate release artifacts  * 6. Run checks and tests  * 7. Commit and tag the release  * 8. Add new [Unreleased] section to changelogs  * 9. Commit next-cycle changelog updates  * 10. Push main and the tag to trigger CI publication and verified pi.dev announcement
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `// The release rewrites package-lock.json. npm 10 (bundled with Node 22) drops the `libc``

  ```text
  // The release rewrites package-lock.json. npm 10 (bundled with Node 22) drops the `libc` // fields that tell npm which native packages are glibc and which are musl builds.
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `function assertPackagesAreRegisteredWithNpm() {`

  ```text
  function assertPackagesAreRegisteredWithNpm() {
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `// Pin and verify the Nix model catalog before modifying versions, so the pin`

  ```text
  // Pin and verify the Nix model catalog before modifying versions, so the pin // lands in the release commit and a failure leaves the worktree clean. console.log("Pinning and building with the newest model catalog for Nix..."); await pinAndBuildWithNewestModelCatalog();
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `function bumpOrSetVersion(target) {`

  ```text
  function bumpOrSetVersion(target) {
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `function updateChangelogsForRelease(version) {`

  ```text
  function updateChangelogsForRelease(version) {
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `// 5. Regenerate release artifacts`

  ```text
  // 5. Regenerate release artifacts console.log("Regenerating release artifacts..."); run("npm run generate:models"); run("npm run check:model-data"); run("npm run install-lock:coding-agent");
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `// 6. Run checks and tests`

  ```text
  // 6. Run checks and tests console.log("Running checks..."); run("npm run check"); console.log();  console.log("Building packages for tests..."); run("npm run build:offline"); console.log();  // PI_RELEASE_SKIP_TESTS=1 skips the test suite, e.g. when it already passed in `npm run release:local` // and an overloaded machine makes timing-sensitive tests fail. Checks and the install check still run. if (process.env.PI_RELEASE_SKIP_TESTS === "1") { 	console.log("Skipping tests (PI_RELEASE_SKIP_TESTS=1)\n"); } else { 	console.log("Running tests..."); 	run("./test.sh"); 	console.log(); }  console.log("Checking the packed coding-agent consumer install..."); run("npm run check:package-install");
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `function stageChangedFiles() {`

  ```text
  function stageChangedFiles() {
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `function addUnreleasedSection() {`

  ```text
  function addUnreleasedSection() {
  ```

- [`scripts/release.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/release.mjs) — text: `run("git push origin main");`

  ```text
  run("git push origin main"); run(`git push origin v${version}`);
  ```

核验：`v1.10.0`

### E027

tag 推出后不得重跑 release 脚本

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `The release script pins the newest published model catalog for Nix (`nix/model-catalog.json`) and builds the checkout with it as the Nix build does (it fails if that catalog predates main's model changes; publish one first), bumps all package versions, updates changelogs, regenerates release artifacts, runs `npm run check`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, adds fresh `## ［Unreleased］` changelog sections, commits `Add ［Unreleased］ section for next cycle`, then pushes `main` and the tag. Do not rerun the release script after a tag was pushed.`，提示行 46

  ```text
  The release script pins the newest published model catalog for Nix (`nix/model-catalog.json`) and builds the checkout with it as the Nix build does (it fails if that catalog predates main's model changes; publish one first), bumps all package versions, updates changelogs, regenerates release artifacts, runs `npm run check`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, adds fresh `## [Unreleased]` changelog sections, commits `Add [Unreleased] section for next cycle`, then pushes `main` and the tag. Do not rerun the release script after a tag was pushed.
  ```

核验：`v1.10.0`

### E028

公开放最后：二进制先入 draft，后续失败由 cleanup 删除草稿

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `description: 'Source ref to build/publish (defaults to tag; use only for release recovery)'`，提示行 14

  ```text
  description: 'Source ref to build/publish (defaults to tag; use only for release recovery)'
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `# Keep the public GitHub Release publication last. Binary assets are staged in`，提示行 25

  ```text
  # Keep the public GitHub Release publication last. Binary assets are staged in   # a draft release first; cleanup removes the draft if later publishing fails.
  ```

核验：`v1.10.0`

### E029

六个阶段 + 并行 3b env-daemons；publish-npm 的 needs 含两者

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `- name: Build binaries from source archive`

  ```text
  - name: Build binaries from source archive         run: |           set -euo pipefail            VERSION="${RELEASE_TAG#v}"           build_root="$(mktemp -d)"           trap 'rm -rf "${build_root}"' EXIT           tar -xzf "release-assets/pi-${VERSION}-source.tar.gz" -C "${build_root}"           "${build_root}/pi-${VERSION}/scripts/build-binaries.sh" \             --offline-model-data \             --out "${GITHUB_WORKSPACE}/packages/coding-agent/binaries"
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `smoke-test-binaries:`

  ```text
  smoke-test-binaries:     runs-on: ${{ matrix.runner }}     needs: build     strategy:       fail-fast: false       matrix:         runner:           - ubuntu-latest           - macos-latest           - windows-latest
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `stage-github-release:`

  ```text
  stage-github-release:     runs-on: ubuntu-latest     needs:       - build       - smoke-test-binaries
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `# The pi-env daemon for every remote system @earendil-works/pi-env supports; the npm package ships them all.`

  ```text
  # The pi-env daemon for every remote system @earendil-works/pi-env supports; the npm package ships them all.   env-daemons:     uses: ./.github/workflows/env-daemons.yml
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `needs: ［stage-github-release, env-daemons］`

  ```text
  publish-npm:     runs-on: ubuntu-latest     needs: [stage-github-release, env-daemons]     environment: npm-publish
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `announce-pi-dev-release:`

  ```text
  announce-pi-dev-release:     runs-on: ubuntu-latest     needs: publish-npm     environment: pi-model-upload
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `publish-github-release:`

  ```text
  publish-github-release:     runs-on: ubuntu-latest     needs:       - stage-github-release       - publish-npm       - announce-pi-dev-release
  ```

核验：`v1.10.0`

### E030

公告：逐包校验 npm 版本与 tarball；release record 与 installer 用 if-none-match；latest 指针乐观锁且不降级

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `for (const pkg of packages) {`

  ```text
  for (const pkg of packages) { 		if (pkg.version !== options.version) { 			throw new Error(`${pkg.name} is ${pkg.version}; expected ${options.version}`); 		} 	}
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `async function resolvePackageFromNpm(pkg) {`，提示行 70

  ```text
  async function resolvePackageFromNpm(pkg) {
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `if (condition?.missing) args.push("--if-none-match", "*");`

  ```text
  if (condition?.etag) args.push("--if-match", condition.etag); 	if (condition?.missing) args.push("--if-none-match", "*");
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `export async function advanceLatestRelease(version, readLatest, writeLatest) {`

  ```text
  export async function advanceLatestRelease(version, readLatest, writeLatest) { 	for (let attempt = 0; attempt < MAX_POINTER_UPDATE_ATTEMPTS; attempt++) { 		const current = await readLatest(); 		if (current && compareReleaseVersions(version, current.version) <= 0) { 			return { advanced: false, version: current.version }; 		}  		const updated = await writeLatest(current ? { etag: current.etag } : { missing: true }); 		if (updated) { 			return { advanced: true, version }; 		} 	}
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `"public, max-age=31536000, immutable",`

  ```text
  "public, max-age=31536000, immutable",
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: ``${INSTALLER_PREFIX}/latest.json`,`

  ```text
  putJson( 					options.bucket, 					options.endpoint, 					latestPath, 					`${INSTALLER_PREFIX}/latest.json`, 					"no-store", 					condition, 				),
  ```

核验：`v1.10.0`

### E031

Nix 线：tag 构建要求版本等于 tag；stable 只 fast-forward 不回退

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `test "$(./result/bin/pi --version)" = "${GITHUB_REF_NAME#v}"`

  ```text
  - name: Smoke-test         run: |           ./result/bin/pi --version           ./result/bin/pi --help > /dev/null           if [[ "${GITHUB_REF_TYPE}" == "tag" ]]; then             test "$(./result/bin/pi --version)" = "${GITHUB_REF_NAME#v}"           fi
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `# Without --force, the push fails unless it is a fast-forward, so stable`

  ```text
  # Without --force, the push fails unless it is a fast-forward, so stable       # never moves back to an older release.       - name: Fast-forward stable to the release         run: git push origin "${GITHUB_SHA}:refs/heads/stable"
  ```

核验：`v1.10.0`

### E032

三处幂等：npm 已发布则跳过；公告对象 if-none-match；草稿 Release 由 cleanup job 兜底

- [`scripts/publish.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish.mjs) — text: `function isPublished(name, version) {`，提示行 13

  ```text
  function isPublished(name, version) {
  ```

- [`scripts/publish.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish.mjs) — text: `if (pkg.published) {`

  ```text
  if (pkg.published) { 			console.log(`Skipping ${pkg.name}@${pkg.version}: already published\n`); 			continue; 		}
  ```

- [`scripts/publish.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish.mjs) — text: `const args = ［"publish", pkg.tarballPath, "--access", "public", "--provenance", "--ignore-scripts"］;`，提示行 54

  ```text
  const args = ["publish", pkg.tarballPath, "--access", "public", "--provenance", "--ignore-scripts"];
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `if (condition?.missing) args.push("--if-none-match", "*");`

  ```text
  if (condition?.etag) args.push("--if-match", condition.etag); 	if (condition?.missing) args.push("--if-none-match", "*");
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `cleanup-draft-github-release:`

  ```text
  cleanup-draft-github-release:     runs-on: ubuntu-latest     needs:       - build       - stage-github-release       - publish-npm       - announce-pi-dev-release       - publish-github-release     if: ${{ always() && needs.stage-github-release.result != 'skipped' && (needs.stage-github-release.result != 'success' || needs.publish-npm.result != 'success' || needs.announce-pi-dev-release.result != 'success' || needs.publish-github-release.result != 'success') }}
  ```

核验：`v1.10.0`

### E033

恢复动作：修好重跑失败 job，不重跑 release；Nix 的 tag 不能修，source_ref 仅供恢复

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `6. **If CI publish or announcement fails**: inspect the failed job. The publish helper is idempotent and skips package versions already present on npm; the announcement job rechecks availability before updating the R2 marker. Rerun the failed job or workflow after fixing CI or transient npm issues. Do not rerun `npm run release:patch` or `npm run release:minor` for the same version.`，提示行 52

  ```text
  6. **If CI publish or announcement fails**: inspect the failed job. The publish helper is idempotent and skips package versions already present on npm; the announcement job rechecks availability before updating the R2 marker. Rerun the failed job or workflow after fixing CI or transient npm issues. Do not rerun `npm run release:patch` or `npm run release:minor` for the same version.
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `5. **CI builds the Nix release**: the tag push also triggers `.github/workflows/nix.yml`, which builds the tagged flake on Linux and macOS and then fast-forwards the `stable` branch to the release commit. `nix run github:earendil-works/pi/stable` runs the latest release. If the Nix build fails, `stable` stays on the previous release; the tag cannot be fixed, so fix `main` and ship the fix in the next release.`，提示行 50

  ```text
  5. **CI builds the Nix release**: the tag push also triggers `.github/workflows/nix.yml`, which builds the tagged flake on Linux and macOS and then fast-forwards the `stable` branch to the release commit. `nix run github:earendil-works/pi/stable` runs the latest release. If the Nix build fails, `stable` stays on the previous release; the tag cannot be fixed, so fix `main` and ship the fix in the next release.
  ```

- [`.github/workflows/build-binaries.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/build-binaries.yml) — text: `description: 'Source ref to build/publish (defaults to tag; use only for release recovery)'`，提示行 14

  ```text
  description: 'Source ref to build/publish (defaults to tag; use only for release recovery)'
  ```

核验：`v1.10.0`

## 04-sdlc-reference/04-ci-matrix.md

### E034

主 CI（ci.yml）触发 push main、tags: ['v*.*.*'] 与 PR main；build-check 依次 build、打包并上传 preview-packages artifact（交 preview-packages.yml 发布至 pkg.earendil.com，分支 delete 清理 PR ref）、npm run check、拉取最新 release tag 并跑 check:released-changelogs；test 拆为 8-job 矩阵（ubuntu-latest/macos-latest × coding-agent/durable/chord/other，macOS 经 test.sh 运行，other 档构建 pi-env daemon）；另有独立 mcp-conformance job

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `tags: ［'v*.*.*'］`

  ```text
  push:     branches: [main]     # The release commit is pushed together with the next commit, so a push to main never builds it; the tag run does,     # and preview-packages.yml releases its packages on pkg.earendil.com.     tags: ['v*.*.*']   pull_request:     branches: [main]
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `- name: Pack preview packages`

  ```text
  - name: Pack preview packages         if: github.event_name == 'push' || github.event.pull_request.head.repo.full_name == github.repository         env:           # Pull request runs check out a merge commit; tarballs are keyed by the PR head commit.           SHA: ${{ github.event.pull_request.head.sha || github.sha }}         run: node scripts/preview-packages.mjs pack --sha "$SHA" --out "$RUNNER_TEMP/preview-packages"
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `- name: Check released changelog sections`

  ```text
  - name: Check released changelog sections         run: npm run check:released-changelogs
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `os: ［ubuntu-latest, macos-latest］`

  ```text
  strategy:       fail-fast: false       matrix:         os: [ubuntu-latest, macos-latest]         name: [coding-agent, durable, chord, other]
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `- name: Build the pi-env daemon`

  ```text
  - name: Build the pi-env daemon         if: matrix.name == 'other'         run: npm run build:daemon --workspace packages/env        - name: Test         if: runner.os == 'Linux'         run: scripts/test-suite.sh "${{ matrix.name }}"        - name: Test (macOS, through test.sh)         if: runner.os == 'macOS'         run: ./test.sh scripts/test-suite.sh "${{ matrix.name }}"
  ```

- [`.github/workflows/preview-packages.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/preview-packages.yml) — text: `It reads the CI artifact as data and never checks out or runs PR code.`

  ```text
  # Publishes the preview packages that CI packed for main, for release tags and for PRs from branches of this repo to # pkg.earendil.com, moving the `main` or `pr-<number>` ref, and deletes a PR's ref when its branch is deleted. A # release tag (v1.2.3) is released there: its packages are kept for good under the tag, and the `latest` ref moves to # it. Internal users can install a release from there as soon as CI passed, without waiting for the npm release. # Releases come from main in version order: `latest` follows the newest tag run, except for pre-releases (v1.2.3-rc.1), # and a tag on a commit off main is not released. It reads the CI artifact as data and never checks out or runs PR code.
  ```

核验：`v1.10.0`

### E035

mcp-conformance 是独立 job，用官方 conformance 套件对 baseline.json 锁协议兼容

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `mcp-conformance:`

  ```text
  mcp-conformance:     runs-on: ubuntu-latest
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `# Runs pi's MCP client from source against the pinned official conformance suite and fails on`

  ```text
  # Runs pi's MCP client from source against the pinned official conformance suite and fails on       # regressions against packages/coding-agent/test/mcp-conformance/baseline.json.       - name: MCP client conformance         run: npm run test:mcp-conformance
  ```

核验：`v1.10.0`

### E036

根 npm test = 脚本单测 + 各 workspace test；CI 经 scripts/test-suite.sh 按档拆跑；evals 的普通单测在 CI 内，真实模型 eval 不在

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `"test": "npm run test:scripts && npm run test --workspace packages --if-present",`，提示行 40

  ```text
  "test": "npm run test:scripts && npm run test --workspace packages --if-present",
  ```

- [`scripts/test-suite.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/test-suite.sh) — text: `# Runs one of CI's test suites: coding-agent, durable or chord`

  ```text
  # Runs one of CI's test suites: coding-agent, durable or chord (that workspace's tests), or other (the scripts' tests # and every other workspace, so new packages are tested without editing the workflow).
  ```

- [`packages/evals/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/package.json) — text: `"test": "vitest run --config vitest.test.config.ts"`，提示行 11

  ```text
  "test": "vitest run --config vitest.test.config.ts"
  ```

- [`packages/evals/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/package.json) — text: `"eval": "npm run eval:host && npm run eval:docs --",`，提示行 8

  ```text
  "eval": "npm run eval:host && npm run eval:docs --",
  ```

核验：`v1.10.0`

### E037

env.yml 路径门控的 PR/push/手动检查，四个 job：daemons / check / release-daemons（六平台）/ tests（五 OS）

- [`.github/workflows/env.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env.yml) — text: `branches: ［main, "durable-env-*"］`

  ```text
  on:   push:     branches: [main, "durable-env-*"]     paths: ["packages/durable/src/env/**", "packages/durable/src/tools/**", "packages/durable/test/env-*", "packages/env/**", ".github/workflows/env.yml", ".github/workflows/env-daemons.yml"]   pull_request:     branches: [main]     paths: ["packages/durable/src/env/**", "packages/durable/src/tools/**", "packages/durable/test/env-*", "packages/env/**", ".github/workflows/env.yml", ".github/workflows/env-daemons.yml"]   workflow_dispatch:
  ```

- [`.github/workflows/env.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env.yml) — text: `uses: ./.github/workflows/env-daemons.yml`

  ```text
  daemons:     uses: ./.github/workflows/env-daemons.yml     permissions:       contents: read    check:     needs: daemons     runs-on: ubuntu-latest
  ```

- [`.github/workflows/env.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env.yml) — text: `if (missing.length || unexpected.length) { console.error({ missing, unexpected }); process.exit(1); }`，提示行 70

  ```text
  if (missing.length || unexpected.length) { console.error({ missing, unexpected }); process.exit(1); }
  ```

- [`.github/workflows/env.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env.yml) — text: `# The pi-env tests against each release build of the daemon, as the npm package ships it.`

  ```text
  # The pi-env tests against each release build of the daemon, as the npm package ships it.   release-daemons:     needs: daemons     strategy:       fail-fast: false       matrix:         include:           - { os: ubuntu-latest, name: linux-x64 }           - { os: ubuntu-24.04-arm, name: linux-arm64 }           - { os: macos-latest, name: darwin-arm64 }           # Under Rosetta on the Apple silicon runner.           - { os: macos-latest, name: darwin-x64 }           - { os: windows-latest, name: windows-x64 }           - { os: windows-11-arm, name: windows-arm64 }
  ```

- [`.github/workflows/env.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env.yml) — text: `os: ［ubuntu-latest, ubuntu-24.04-arm, macos-latest, windows-latest, windows-11-arm］`

  ```text
  tests:     strategy:       fail-fast: false       matrix:         os: [ubuntu-latest, ubuntu-24.04-arm, macos-latest, windows-latest, windows-11-arm]
  ```

- [`.github/workflows/env-daemons.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/env-daemons.yml) — text: `name: pi-env daemons`，提示行 1

  ```text
  name: pi-env daemons
  ```

核验：`v1.10.0`

### E038

nix.yml 五类触发；pin 刷新按 provider/type/api 判 stale；三系统 build；stable fast-forward；bot 回写 pin

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `# Catches packaging drift from changes pushed to main without a pull request.`

  ```text
  on:   push:     tags:       - 'v*.*.*'   pull_request:     branches: [main]     paths:       - '.github/workflows/nix.yml'       - 'flake.lock'       - 'flake.nix'       - 'nix/**'       - 'package-lock.json'       - 'packages/*/package.json'       - 'packages/coding-agent/install-lock/**'       - 'packages/ai/scripts/hydrate-model-catalog.ts'       - 'scripts/update-model-catalog-pin.mjs'   workflow_run:     workflows:       - Publish Model Catalog     types:       - completed   # Catches packaging drift from changes pushed to main without a pull request.   schedule:     - cron: '43 5 * * *'   workflow_dispatch:
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `- name: Refresh the model catalog pin if stale`，提示行 68

  ```text
  - name: Refresh the model catalog pin if stale
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `or its provider/type/API model groups`

  ```text
  # the newest catalog only if the current one no longer hydrates main (for # example after a provider was added) or its provider/type/API model groups # differ from the newest catalog for one of main's providers
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `system: aarch64-darwin`

  ```text
  build:     needs: pin     # After a catalog publication, only build when the pin changed.     if: ${{ github.event_name != 'workflow_run' || needs.pin.outputs.updated == 'true' }}     strategy:       fail-fast: false       matrix:         include:           - runner: ubuntu-latest             system: x86_64-linux           - runner: ubuntu-24.04-arm             system: aarch64-linux           - runner: macos-latest             system: aarch64-darwin
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `update-stable:`

  ```text
  update-stable:     needs: build     if: ${{ github.ref_type == 'tag' }}
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `commit-pin:`

  ```text
  commit-pin:     needs:       - pin       - build     if: ${{ github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && needs.pin.outputs.updated == 'true' }}
  ```

核验：`v1.10.0`

### E039

npm-audit 每日/手动运行，production-only，moderate 及以上未接受即失败并校验 registry 签名

- [`.github/workflows/npm-audit.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/npm-audit.yml) — text: `cron: '37 7 * * *'`

  ```text
  on:   schedule:     - cron: '37 7 * * *'   workflow_dispatch:
  ```

- [`.github/workflows/npm-audit.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/npm-audit.yml) — text: `- name: Install dependencies without lifecycle scripts`

  ```text
  - name: Install dependencies without lifecycle scripts         run: npm ci --ignore-scripts --no-audit --no-fund        - name: Audit production vulnerabilities         run: node scripts/npm-audit.mjs        - name: Verify registry signatures         run: npm audit signatures --omit=dev
  ```

- [`scripts/npm-audit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/npm-audit.mjs) — text: `// Runs `npm audit --omit=dev` and fails on advisories at or above the audit`，提示行 1

  ```text
  // Runs `npm audit --omit=dev` and fails on advisories at or above the audit // level, except for advisories that were reviewed and accepted below.
  ```

- [`scripts/npm-audit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/npm-audit.mjs) — text: `for (const id of Object.keys(acceptedAdvisories)) {`

  ```text
  for (const id of Object.keys(acceptedAdvisories)) { 	if (!seenAccepted.has(id)) { 		console.log(`::warning::Accepted advisory ${id} no longer matches; remove it from scripts/npm-audit.mjs.`); 	} }
  ```

核验：`v1.10.0`

### E040

模型目录数据链：generate 校验并做兼容检查；publish 有窗口限制；脚本拒绝不一致目录、用 SHA-256 作 revision、已当前则跳过

- [`.github/workflows/publish-model-catalog.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/publish-model-catalog.yml) — text: `cron: '17 8-13 * * 1-5'`

  ```text
  on:   workflow_run:     workflows:       - CI     types:       - completed   pull_request:     paths:       - '.github/workflows/publish-model-catalog.yml'       - '.gitignore'       - 'package.json'       - 'packages/ai/**'       - 'scripts/check-model-catalog-compat.mjs'       - 'scripts/model-catalog-minimum-version.mjs'       - 'scripts/model-catalog-protocol.ts'       - 'scripts/publish-model-catalog.mjs'   # GitHub schedules use UTC. Run hourly candidates across the CET/CEST   # boundaries; the publish job only uploads at 10:17, 12:17, and 14:17   # Europe/Vienna time.   schedule:     - cron: '17 8-13 * * 1-5'   workflow_dispatch:
  ```

- [`.github/workflows/publish-model-catalog.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/publish-model-catalog.yml) — text: `- name: Check the model catalog against the latest release`

  ```text
  - name: Generate model catalog JSON         run: npm run generate:model-catalog        - name: Validate model catalog JSON         run: npm run check:model-catalog        # pi.dev serves the catalog to released pi >= MINIMUM_PI_VERSION. Fail before       # publishing if the latest release's code cannot handle it.       - name: Check the model catalog against the latest release         run: npm run check:model-catalog-compat
  ```

- [`.github/workflows/publish-model-catalog.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/publish-model-catalog.yml) — text: `# The compatibility check reads the latest release's source from its git tag.`，提示行 52

  ```text
  # The compatibility check reads the latest release's source from its git tag.
  ```

- [`.github/workflows/publish-model-catalog.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/publish-model-catalog.yml) — text: `environment: pi-model-upload`

  ```text
  publish:     if: ${{ github.event_name == 'schedule' || github.event_name == 'workflow_run' || (github.event_name == 'workflow_dispatch' && inputs.publish) }}     needs: generate     runs-on: ubuntu-latest     environment: pi-model-upload
  ```

- [`.github/workflows/publish-model-catalog.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/publish-model-catalog.yml) — text: `- name: Check publication window`，提示行 119

  ```text
  - name: Check publication window
  ```

- [`scripts/publish-model-catalog.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-model-catalog.mjs) — text: `const JSON_CONTENT_TYPE = "application/json; charset=utf-8";`，提示行 28

  ```text
  const JSON_CONTENT_TYPE = "application/json; charset=utf-8";
  ```

- [`scripts/publish-model-catalog.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-model-catalog.mjs) — text: `const providersDir = join(inputDir, "providers");`，提示行 88

  ```text
  const providersDir = join(inputDir, "providers");
  ```

- [`scripts/publish-model-catalog.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-model-catalog.mjs) — text: `const digest = createHash("sha256").update(allModelsBytes).digest("hex");`，提示行 160

  ```text
  const digest = createHash("sha256").update(allModelsBytes).digest("hex");
  ```

- [`scripts/publish-model-catalog.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-model-catalog.mjs) — text: `Model catalog ${bundle.revision} is already current; no objects uploaded.`

  ```text
  if (currentIndex?.defaultRevision === bundle.revision && currentEntry?.revision === bundle.revision) { 			console.log(`Model catalog ${bundle.revision} is already current; no objects uploaded.`); 			return; 		}
  ```

核验：`v1.10.0`

### E041

不在普通 PR 主 CI 内的专门线：Mac 原生应用构建/签名/发布工作流 p4-mac.yml（自动触发已暂停，仅 workflow_dispatch 发布至 dl.earendil.com）与 p2-mac-nightly.yml（每日定时与手动发布至 pkg.earendil.com；p2-cloud-bundle.yml 已删除），以及需要 PI_PROVIDER/PI_MODEL 的真实模型评估（eval/eval:host/eval:docs）

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `The host smoke eval, on-demand documentation audit, and documentation-lift evals need `PI_PROVIDER` and `PI_MODEL`.`，提示行 24

  ```text
  The host smoke eval, on-demand documentation audit, and documentation-lift evals need `PI_PROVIDER` and `PI_MODEL`.
  ```

- [`.github/workflows/p4-mac.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/p4-mac.yml) — text: `# Builds the macOS app of p4 (apps/p4-mac) with what it carries, Node and this commit's p4 (ERNDL-1375)`

  ```text
  # Builds the macOS app of p4 (apps/p4-mac) with what it carries, Node and this commit's p4 (ERNDL-1375), and on main # signs it with Developer ID, notarizes it, checks it as Gatekeeper does (ERNDL-1089) and publishes it to its update # channel on dl.earendil.com, which installed apps update from through Sparkle (ERNDL-1384).
  ```

- [`.github/workflows/p4-mac.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/p4-mac.yml) — text: `# Paused (owner, 2026-12-10, ERNDL-1089): no automatic runs until the Mac app's CI is fully working and robust.`

  ```text
  # Paused (owner, 2026-12-10, ERNDL-1089): no automatic runs until the Mac app's CI is fully working and robust. Only a   # dispatch runs it: on main a signed nightly, from another branch the unsigned path. To re-enable, restore these   # triggers.
  ```

- [`.github/workflows/p2-mac-nightly.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/p2-mac-nightly.yml) — text: `# Builds the Pi Mac app (apps/p2-mac) every night from the newest commit on main that passed CI`

  ```text
  # Builds the Pi Mac app (apps/p2-mac) every night from the newest commit on main that passed CI, and publishes it on # pkg.earendil.com as the `nightly` channel of the app `pi-mac`: a signed, notarized DMG that carries p2 and Node # (apps/p2-mac/scripts/package-app.sh). Installed apps update themselves from the channel's appcast through Sparkle. # A night without new commits builds nothing. Never runs for PRs: the job holds the signing keys.
  ```

- `.github/workflows/p2-cloud-bundle.yml`：**v1.10.0 起不存在**
核验：`v1.10.0`

## 04-sdlc-reference/05-testing-layers.md

### E042

test.sh 构造隔离 home/npm 配置，只删带 marker 的 pi-test.* 目录，用 env -i 白名单跑测试；传入参数时用参数替换被隔离执行的命令

- [`test.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/test.sh) — text: `# Isolate user resources, credentials, temporary files, and tool configuration.`，提示行 4

  ```text
  # Isolate user resources, credentials, temporary files, and tool configuration.
  ```

- [`test.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/test.sh) — text: `# Only remove the marked directory created above, never an unverified path.`，提示行 15

  ```text
  # Only remove the marked directory created above, never an unverified path.
  ```

- [`test.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/test.sh) — text: `# Start from an empty environment and allow only required platform and test settings.`，提示行 39

  ```text
  # Start from an empty environment and allow only required platform and test settings.
  ```

- [`test.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/test.sh) — text: `# Preserve CI detection only for runner behavior and test reporting.`，提示行 77

  ```text
  # Preserve CI detection only for runner behavior and test reporting.
  ```

- [`test.sh`](https://github.com/earendil-works/pi/blob/v1.10.0/test.sh) — text: `# Arguments replace the command run in the isolated environment (CI runs one suite: scripts/test-suite.sh <suite>). ［［ $`，提示行 86

  ```text
  # Arguments replace the command run in the isolated environment (CI runs one suite: scripts/test-suite.sh <suite>). [[ $# -gt 0 ]] || set -- npm test echo "Running tests without API keys in isolated home: $test_root/home" env -i "${test_env[@]}" "$@"
  ```

核验：`v1.10.0`

### E043

suite 规则：用 harness.ts 与 faux provider，不用真实 key/网络，保持 CI 安全

- [`packages/coding-agent/test/suite/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/README.md) — text: `- Use `test/suite/harness.ts``，提示行 6

  ```text
  - Use `test/suite/harness.ts`
  ```

- [`packages/coding-agent/test/suite/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/README.md) — text: `- Do not use real provider APIs, real API keys, network calls, or paid tokens`，提示行 8

  ```text
  - Do not use real provider APIs, real API keys, network calls, or paid tokens
  ```

核验：`v1.10.0`

### E044

harness 用假 provider + 假 key，但 Agent/AgentSession 是真实实现，资源加载默认替身，响应脚本化、事件收集

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `const fauxProvider: FauxProviderRegistration = registerFauxProvider({`，提示行 153

  ```text
  const fauxProvider: FauxProviderRegistration = registerFauxProvider({
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `await authStorage.modify(model.provider, async () => ({ type: "api_key", key: "faux-key" }));`，提示行 168

  ```text
  await authStorage.modify(model.provider, async () => ({ type: "api_key", key: "faux-key" }));
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `const agent = new Agent({`，提示行 195

  ```text
  const agent = new Agent({
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `? await createTestExtensionsResult(options.extensionFactories, tempDir)`，提示行 229

  ```text
  ? await createTestExtensionsResult(options.extensionFactories, tempDir)
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `session.subscribe((event) => {`，提示行 250

  ```text
  session.subscribe((event) => {
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `setResponses: fauxProvider.setResponses,`，提示行 262

  ```text
  setResponses: fauxProvider.setResponses,
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `return events.filter((event): event is Extract<AgentSessionEvent, { type: T }> => event.type === type);`，提示行 267

  ```text
  return events.filter((event): event is Extract<AgentSessionEvent, { type: T }> => event.type === type);
  ```

核验：`v1.10.0`

### E045

faux provider 经 pi-ai 的 ./compat 子路径公开导出，宿主 harness 自身也这样导入

- [`packages/ai/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/package.json) — text: `"./compat": {`，提示行 22

  ```text
  "./compat": {
  ```

- [`packages/ai/src/compat.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/src/compat.ts) — text: `export function registerFauxProvider(options: RegisterFauxProviderOptions = {}): FauxProviderRegistration {`，提示行 162

  ```text
  export function registerFauxProvider(options: RegisterFauxProviderOptions = {}): FauxProviderRegistration {
  ```

- [`packages/ai/src/compat.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/src/compat.ts) — text: `export function streamSimple<TApi extends Api>(`，提示行 278

  ```text
  export function streamSimple<TApi extends Api>(
  ```

- [`packages/coding-agent/test/suite/harness.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/test/suite/harness.ts) — text: `import { registerFauxProvider, streamSimple } from "@earendil-works/pi-ai/compat";`，提示行 18

  ```text
  import { registerFauxProvider, streamSimple } from "@earendil-works/pi-ai/compat";
  ```

核验：`v1.10.0`

### E046

release smoke 标准：Node 与 Bun 各跑一次真实 prompt 并等模型回复，启动不算通过

- [`.pi/skills/interactive-testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/interactive-testing.md) — text: `For release smoke tests, start the tmux session with `-c /tmp` and replace `./pi-test.sh` with the absolute path to the release binary. Test both Node and Bun binaries separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test.`，提示行 19

  ```text
  For release smoke tests, start the tmux session with `-c /tmp` and replace `./pi-test.sh` with the absolute path to the release binary. Test both Node and Bun binaries separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test.
  ```

核验：`v1.10.0`

### E047

evals 文档评估：Docker 配对 with/without docs，两臂各一分数才计入 lift，需要 PI_PROVIDER/PI_MODEL，单次不能证明稳定性

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `- `*.docs.eval.ts` is a documentation-lift eval. `eval:docs` runs each case in isolated `without_docs` and `with_docs` containers and reports lift.`，提示行 9

  ```text
  - `*.docs.eval.ts` is a documentation-lift eval. `eval:docs` runs each case in isolated `without_docs` and `with_docs` containers and reports lift.
  ```

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: ``without_docs` omits the coding-agent `README.md`, `CHANGELOG.md`, `docs/`, and `examples/`, then removes the Pi documentation-routing section from the default system prompt.`，提示行 84

  ```text
  `without_docs` omits the coding-agent `README.md`, `CHANGELOG.md`, `docs/`, and `examples/`, then removes the Pi documentation-routing section from the default system prompt.
  ```

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `1. Mounts the repository ephemerally for a Docker build, packs the current workspace packages using the repository's consumer-install machinery, then creates separate `without_docs` and `with_docs` images from the staged runtime.`，提示行 73

  ```text
  1. Mounts the repository ephemerally for a Docker build, packs the current workspace packages using the repository's consumer-install machinery, then creates separate `without_docs` and `with_docs` images from the staged runtime.
  ```

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `A pair contributes to pass-rate lift only when both arms produce exactly one score. Missing, duplicate, skipped, pending, unscored, or errored arms block the pair. If any pair in an eval set is blocked, headline pass rates are withheld. Missing telemetry remains unavailable rather than being treated as zero.`，提示行 103

  ```text
  A pair contributes to pass-rate lift only when both arms produce exactly one score. Missing, duplicate, skipped, pending, unscored, or errored arms block the pair. If any pair in an eval set is blocked, headline pass rates are withheld. Missing telemetry remains unavailable rather than being treated as zero.
  ```

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `Documentation evals allow only `read`, `write`, `edit`, `grep`, `find`, and `ls` by default. They do not expose shell or web-search tools. Provider traffic still requires container network access, so Docker alone cannot prove that arbitrary code written by an agent never uses the network.`，提示行 90

  ```text
  Documentation evals allow only `read`, `write`, `edit`, `grep`, `find`, and `ls` by default. They do not expose shell or web-search tools. Provider traffic still requires container network access, so Docker alone cannot prove that arbitrary code written by an agent never uses the network.
  ```

- [`packages/evals/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/README.md) — text: `The host smoke eval, on-demand documentation audit, and documentation-lift evals need `PI_PROVIDER` and `PI_MODEL`.`，提示行 105

  ```text
  The host smoke eval, on-demand documentation audit, and documentation-lift evals need `PI_PROVIDER` and `PI_MODEL`.
  ```

核验：`v1.10.0`

## 04-sdlc-reference/03-check-pipeline.md

### E048

check 链：biome（--write，warning 即失败）→ pinned-deps → runtime-deps → ts-imports → entry-graphs → install-lock → tsc → examples tsc → browser-smoke

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `"check": "node scripts/biome-check.mjs --write && npm run check:pinned-deps && npm run check:runtime-deps && npm run check:ts-impo`，提示行 21

  ```text
  "check": "node scripts/biome-check.mjs --write && npm run check:pinned-deps && npm run check:runtime-deps && npm run check:ts-imports && npm run check:entry-graphs && npm run check:install-lock:coding-agent && tsc --noEmit && tsc --noEmit -p packages/coding-agent/examples/tsconfig.json && npm run check:browser-smoke",
  ```

核验：`v1.10.0`

### E049

pinned-deps：所有直接 registry 依赖（含内部包）必须 exact，非 registry specifier 跳过

- [`scripts/check-pinned-deps.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-pinned-deps.mjs) — text: `for (const ［name, specifier］ of Object.entries(dependencies)) {`，提示行 47

  ```text
  for (const [name, specifier] of Object.entries(dependencies)) {
  ```

- [`scripts/check-pinned-deps.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-pinned-deps.mjs) — text: `function isNonRegistrySpecifier(specifier) {`，提示行 24

  ```text
  function isNonRegistrySpecifier(specifier) {
  ```

- [`scripts/check-pinned-deps.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-pinned-deps.mjs) — text: `function getVersionSpecifier(specifier) {`，提示行 28

  ```text
  function getVersionSpecifier(specifier) {
  ```

核验：`v1.10.0`

### E050

runtime-deps：检查公开 workspace 包 src 的静态 import/export/require，要求依赖已声明

- [`scripts/check-runtime-deps.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-runtime-deps.mjs) — text: `function checkSource(source, manifest) {`，提示行 26

  ```text
  function checkSource(source, manifest) {
  ```

核验：`v1.10.0`

### E051

ts-imports：禁止 .ts 源码里相对 .js 说明符

- [`scripts/check-ts-relative-imports.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-ts-relative-imports.mjs) — text: `function isRelativeJavaScriptSpecifier(specifier) {`，提示行 37

  ```text
  function isRelativeJavaScriptSpecifier(specifier) {
  ```

- [`scripts/check-ts-relative-imports.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-ts-relative-imports.mjs) — text: `if (failures.length > 0) {`，提示行 101

  ```text
  if (failures.length > 0) {
  ```

核验：`v1.10.0`

### E052

entry-graphs：入口即成本合同；按入口给 maxFiles/forbid/allow 预算，只计 value import

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `* Entry points are cost contracts.`，提示行 3

  ```text
  * Entry points are cost contracts.
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `* Only value imports count. `import type` / `export type` are erased before Node sees them.`，提示行 11

  ```text
  * Only value imports count. `import type` / `export type` are erased before Node sees them.
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `"./models": {`，提示行 38

  ```text
  "./models": {
  ```

核验：`v1.10.0`

### E053

install-lock --check：重生成并逐字比对；带 install script 的包须在显式 allowlist

- [`scripts/generate-coding-agent-install-lock.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/generate-coding-agent-install-lock.mjs) — text: `const allowedInstallScriptPackages = new Map(［`，提示行 17

  ```text
  const allowedInstallScriptPackages = new Map([
  ```

- [`scripts/generate-coding-agent-install-lock.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/generate-coding-agent-install-lock.mjs) — text: `if (!packageName || !entry.version) {`，提示行 320

  ```text
  if (!packageName || !entry.version) {
  ```

核验：`v1.10.0`

### E054

browser-smoke：用 esbuild 打浏览器目标，断言包含中立入口且不含 node adapter/被禁依赖

- [`scripts/check-browser-smoke.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-browser-smoke.mjs) — text: `for (const expectedInput of ［`，提示行 66

  ```text
  for (const expectedInput of [
  ```

- [`scripts/check-browser-smoke.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-browser-smoke.mjs) — text: `for (const forbiddenInput of ［`，提示行 100

  ```text
  for (const forbiddenInput of [
  ```

核验：`v1.10.0`

### E055

pre-commit 按序 5 步：无条件 check-lockfile-commit.mjs → 无条件 npm run check → 存在 apps/p2 且 staged 命中 apps/p2/*、packages/*、package*.json、tsconfig*.json 时条件跑 apps/p2 check → 命中 packages/ai/*、packages/web-ui/*、package*.json 时条件再跑一次冗余的 check:browser-smoke → 重新 git add 此前 staged 文件

- [`.husky/pre-commit`](https://github.com/earendil-works/pi/blob/v1.10.0/.husky/pre-commit) — text: `node scripts/check-lockfile-commit.mjs`，提示行 6

  ```text
  node scripts/check-lockfile-commit.mjs
  ```

- [`.husky/pre-commit`](https://github.com/earendil-works/pi/blob/v1.10.0/.husky/pre-commit) — text: `Running formatting, linting, and type checking...`，提示行 12

  ```text
  echo "Running formatting, linting, and type checking..." npm run check
  ```

- [`.husky/pre-commit`](https://github.com/earendil-works/pi/blob/v1.10.0/.husky/pre-commit) — text: `if ［ -d apps/p2 ］; then`，提示行 21

  ```text
  if [ -d apps/p2 ]; then   for file in $STAGED_FILES; do     case "$file" in       apps/p2/*|packages/*|package.json|package-lock.json|tsconfig.json|tsconfig.base.json)         echo "Checking apps/p2..."         npm --prefix apps/p2 run check
  ```

- [`.husky/pre-commit`](https://github.com/earendil-works/pi/blob/v1.10.0/.husky/pre-commit) — text: `RUN_BROWSER_SMOKE=0`，提示行 37

  ```text
  RUN_BROWSER_SMOKE=0 for file in $STAGED_FILES; do   case "$file" in     packages/ai/*|packages/web-ui/*|package.json|package-lock.json)       RUN_BROWSER_SMOKE=1       break       ;;   esac done  if [ $RUN_BROWSER_SMOKE -eq 1 ]; then   echo "Running browser smoke check..."   npm run check:browser-smoke
  ```

- [`.husky/pre-commit`](https://github.com/earendil-works/pi/blob/v1.10.0/.husky/pre-commit) — text: `# Restage files that were previously staged and may have been modified by formatting`，提示行 56

  ```text
  # Restage files that were previously staged and may have been modified by formatting for file in $STAGED_FILES; do   if [ -f "$file" ]; then     git add "$file"   fi done
  ```

核验：`v1.10.0`

### E056

lockfile gate：PI_ALLOW_LOCKFILE_CHANGE 放行、仅 workspace 元数据放行，其余失败并打印人工审查清单

- [`scripts/check-lockfile-commit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-lockfile-commit.mjs) — text: `const stagedFiles = git(［"diff", "--cached", "--name-only"］)`，提示行 77

  ```text
  const stagedFiles = git(["diff", "--cached", "--name-only"])
  ```

- [`scripts/check-lockfile-commit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-lockfile-commit.mjs) — text: `const allowValue = process.env.PI_ALLOW_LOCKFILE_CHANGE;`，提示行 5

  ```text
  const allowValue = process.env.PI_ALLOW_LOCKFILE_CHANGE;
  ```

- [`scripts/check-lockfile-commit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-lockfile-commit.mjs) — text: `if (allowed) {`，提示行 86

  ```text
  if (allowed) {
  ```

- [`scripts/check-lockfile-commit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-lockfile-commit.mjs) — text: `const changes = getLockfilePackageChanges();`，提示行 91

  ```text
  const changes = getLockfilePackageChanges();
  ```

- [`scripts/check-lockfile-commit.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-lockfile-commit.mjs) — text: `console.error("Review lockfile changes before committing:");`，提示行 99

  ```text
  console.error("Review lockfile changes before committing:");
  ```

核验：`v1.10.0`

## 04-sdlc-reference/01-contribution-gates.md

### E057

新贡献者 issue/PR 默认自动关闭；维护者用 lgtmi/lgtm 恢复资格，命令须在回复首或尾

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `All issues and PRs from new contributors are auto-closed by default.`，提示行 23

  ```text
  All issues and PRs from new contributors are auto-closed by default.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Maintainers review auto-closed issues daily and reopen worthwhile ones. Issues that do not meet the quality bar below will not be reopened or receive a reply.`，提示行 27

  ```text
  Maintainers review auto-closed issues daily and reopen worthwhile ones. Issues that do not meet the quality bar below will not be reopened or receive a reply.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `- `lgtmi`: your future issues will not be auto-closed`，提示行 31

  ```text
  - `lgtmi`: your future issues will not be auto-closed
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `The command must be at the start of the reply (optionally after one or more `@username` mentions) or at the end. `lgtmi` does not grant rights to submit PRs. Only `lgtm` grants rights to submit PRs.`，提示行 34

  ```text
  The command must be at the start of the reply (optionally after one or more `@username` mentions) or at the end. `lgtmi` does not grant rights to submit PRs. Only `lgtm` grants rights to submit PRs.
  ```

核验：`v1.10.0`

### E058

issue 质量门槛：用模板、短而具体、值得读

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If you open an issue, you must use one of the two GitHub issue templates.`，提示行 38

  ```text
  If you open an issue, you must use one of the two GitHub issue templates.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If you open an issue, keep it short, concrete, and worth reading.`，提示行 40

  ```text
  If you open an issue, keep it short, concrete, and worth reading.
  ```

核验：`v1.10.0`

### E059

PR 前置：已获 lgtm；npm run check 与 ./test.sh 都通过；不改 CHANGELOG

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Do not open a PR unless you have already been approved by a maintainer using `lgtm` in the command position described above.`，提示行 58

  ```text
  Do not open a PR unless you have already been approved by a maintainer using `lgtm` in the command position described above.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Before submitting a PR:`

  ```text
  Before submitting a PR:  '''bash npm run check ./test.sh '''  Both must pass.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.`，提示行 69

  ```text
  Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.
  ```

核验：`v1.10.0`

### E060

issue-gate 在 issues opened 与手动 workflow_dispatch 触发；受信 bot 与 admin/maintain/write 协作者直接放行；其余无写权限提交者一律加 untriaged 标签，其中批准文件内有 issue/pr 资格者保持打开，未批准者评论说明并以 not_planned 关闭

- [`.github/workflows/issue-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-gate.yml) — text: `# Gate an issue by hand, e.g. when its run on opening never started.`

  ```text
  on:   issues:     types: [opened]   # Gate an issue by hand, e.g. when its run on opening never started.   workflow_dispatch:     inputs:       issue:         description: Issue number         required: true         type: number
  ```

- [`.github/workflows/issue-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-gate.yml) — text: `const TRUSTED_BOT_AUTHORS = new Set(［'dependabot［bot］', 'sentry［bot］', 'claude［bot］'］);`

  ```text
  const TRUSTED_BOT_AUTHORS = new Set(['dependabot[bot]', 'sentry[bot]', 'claude[bot]']);
  ```

- [`.github/workflows/issue-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-gate.yml) — text: `if (!isBotAuthor && ［'admin', 'maintain', 'write'］.includes(permission))`

  ```text
  const permission = await getPermission(issueAuthor);             if (!isBotAuthor && ['admin', 'maintain', 'write'].includes(permission)) {               console.log(`${issueAuthor} is a collaborator with ${permission} access`);               return;             }
  ```

- [`.github/workflows/issue-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-gate.yml) — text: `// Every issue from someone without write access waits for review: labeled untriaged.`

  ```text
  // Every issue from someone without write access waits for review: labeled untriaged. Those from approved             // contributors stay open, the others are closed until a maintainer reopens them.             await github.rest.issues.addLabels({               owner: context.repo.owner,               repo: context.repo.repo,               issue_number: issue.number,               labels: ['untriaged'],             });              if (!isBotAuthor && (capability === 'issue' || capability === 'pr')) {               console.log(`${issueAuthor} is approved for ${capability}`);               return;             }
  ```

- [`.github/workflows/issue-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-gate.yml) — text: `state_reason: 'not_planned',`

  ```text
  await github.rest.issues.update({               owner: context.repo.owner,               repo: context.repo.repo,               issue_number: issue.number,               state: 'closed',               state_reason: 'not_planned',             });
  ```

核验：`v1.10.0`

### E061

issue-triage-labels.yml 在 reopened/labeled 维护分诊标签：重开时移除 untriaged 与 no-action；标 no-action 时移除 untriaged；标 mcp/codemode（指派 mitsuhiko）或 durable（指派 badlogic）时指派负责人，若已关闭则自动重开并清理关闭态标签（不含已删除的 last-read 批量关闭逻辑）；关单时 remove-labels-on-close.yml 摘除 inprogress 与 untriaged

- [`.github/workflows/issue-triage-labels.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-triage-labels.yml) — text: `// Applying one of these labels assigns the user and reopens the issue if it is closed.`

  ```text
  const UNTRIAGED_LABEL = 'untriaged';             const NO_ACTION_LABEL = 'no-action';             // Applying one of these labels assigns the user and reopens the issue if it is closed.             const LABEL_ASSIGNEES = new Map([               ['mcp', 'mitsuhiko'],               ['codemode', 'mitsuhiko'],               ['durable', 'badlogic'],             ]);
  ```

- [`.github/workflows/issue-triage-labels.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-triage-labels.yml) — text: `if (context.payload.action === 'reopened') {`

  ```text
  if (context.payload.action === 'reopened') {               await removeClosedStateLabels(context.issue.number, context.payload.issue);               return;             }              if (context.payload.action === 'labeled' && context.payload.label?.name === NO_ACTION_LABEL) {               await removeLabelIfPresent(context.issue.number, context.payload.issue, UNTRIAGED_LABEL);               return;             }
  ```

- [`.github/workflows/remove-labels-on-close.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/remove-labels-on-close.yml) — text: `Remove inprogress and untriaged labels`，提示行 17

  ```text
  // Closing an issue ends work on it and handles it if it was waiting for review. The issue gate's close keeps // untriaged: it uses the workflow token, whose changes start no workflow runs. const present = new Set((context.payload.issue.labels ?? []).map((label) => label.name)); for (const name of ['inprogress', 'untriaged'].filter((label) => present.has(label))) { await github.rest.issues.removeLabel({ owner: context.repo.owner, repo: context.repo.repo, issue_number: context.issue.number, name, }); console.log(`Removed ${name} from #${context.issue.number}`); }
  ```

核验：`v1.10.0`

### E062

pr-gate 只在 pull_request_target opened 触发；受信 bot（含 robopipi[bot]）与协作者放行，其余批准文件需 capability 恰为 pr，否则关闭 PR

- [`.github/workflows/pr-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/pr-gate.yml) — text: `pull_request_target:`

  ```text
  on:   pull_request_target:     types: [opened]
  ```

- [`.github/workflows/pr-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/pr-gate.yml) — text: `const TRUSTED_BOT_AUTHORS = new Set(［'dependabot［bot］', 'sentry［bot］', 'claude［bot］', 'robopipi［bot］'］);`

  ```text
  const TRUSTED_BOT_AUTHORS = new Set(['dependabot[bot]', 'sentry[bot]', 'claude[bot]', 'robopipi[bot]']);
  ```

- [`.github/workflows/pr-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/pr-gate.yml) — text: `const permission = await getPermission(prAuthor);`

  ```text
  const permission = await getPermission(prAuthor);             if (!isBotAuthor && ['admin', 'maintain', 'write'].includes(permission)) {               console.log(`${prAuthor} is a collaborator with ${permission} access`);               return;             }
  ```

- [`.github/workflows/pr-gate.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/pr-gate.yml) — text: `if (!isBotAuthor && capability === 'pr') {`

  ```text
  if (!isBotAuthor && capability === 'pr') {               console.log(`${prAuthor} is approved for PRs`);               return;             }              console.log(`${prAuthor} is not approved, closing PR`);
  ```

核验：`v1.10.0`

### E063

approve-contributor 在 issue_comment created 生效；评论者需写权限，lgtm→pr、lgtmi→issue，已有 pr 不降级，随后 bot 提交批准文件

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `const approvalAtStartPattern = /^［\s.］*(?:@［A-Za-z0-9］(?:［A-Za-z0-9-］{0,37}［A-Za-z0-9］)?(?:\s*,\s*|［.:］\s*|\s+))*(lgtmi|lgtm)(?=$|［\s］|［^\p{L}\p{N}_\s］)/iu;`，提示行 33

  ```text
  const approvalAtStartPattern = /^[\s.]*(?:@[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?(?:\s*,\s*|[.:]\s*|\s+))*(lgtmi|lgtm)(?=$|[\s]|[^\p{L}\p{N}_\s])/iu;
  ```

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `const { data: permissionLevel } = await github.rest.repos.getCollaboratorPermissionLevel({`，提示行 46

  ```text
  const { data: permissionLevel } = await github.rest.repos.getCollaboratorPermissionLevel({
  ```

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `if (existingCapability === 'pr' || existingCapability === targetCapability) {`

  ```text
  if (existingCapability === 'pr' || existingCapability === targetCapability) {                 alreadyTargets.push(existingEntry?.username ?? username);                 console.log(`${username} is already approved for ${existingCapability}`);                 continue;               }
  ```

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `- name: Commit and push`

  ```text
  - name: Commit and push         if: steps.update.outputs.status == 'changed'         run: |           git config user.name "github-actions[bot]"           git config user.email "github-actions[bot]@users.noreply.github.com"           git add .github/APPROVED_CONTRIBUTORS
  ```

核验：`v1.10.0`

### E064

四类 issue 模板：bug 要求 pi -ne 预验证与最小复现，contribution 是 PR 前置，package-report 走独立入口，config 关闭空白 issue

- [`.github/ISSUE_TEMPLATE/bug.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/ISSUE_TEMPLATE/bug.yml) — text: `**Important:** before reporting an issue in core, please validate first with `pi -ne` that this is not caused by an extension you loaded.`，提示行 14

  ```text
  **Important:** before reporting an issue in core, please validate first with `pi -ne` that this is not caused by an extension you loaded.
  ```

- [`.github/ISSUE_TEMPLATE/bug.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/ISSUE_TEMPLATE/bug.yml) — text: `description: Minimal steps to trigger the bug.`，提示行 28

  ```text
  description: Minimal steps to trigger the bug.
  ```

- [`.github/ISSUE_TEMPLATE/contribution.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/ISSUE_TEMPLATE/contribution.yml) — text: `description: Propose a change or feature (required for new contributors before submitting a PR)`，提示行 2

  ```text
  description: Propose a change or feature (required for new contributors before submitting a PR)
  ```

- [`.github/ISSUE_TEMPLATE/package-report.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/ISSUE_TEMPLATE/package-report.yml) — text: `description: Report a problematic Pi package listed on pi.dev`，提示行 2

  ```text
  description: Report a problematic Pi package listed on pi.dev
  ```

- [`.github/ISSUE_TEMPLATE/config.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/ISSUE_TEMPLATE/config.yml) — text: `blank_issues_enabled: false`，提示行 1

  ```text
  blank_issues_enabled: false
  ```

核验：`v1.10.0`

## 04-sdlc-reference/02-issue-diagnosis-and-session-import.md

### E065

/is 合同：不信 issue 里的分析，独立读全代码、追执行路径、只提议不实现

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `3. Do not trust analysis written in the issue. Independently verify behavior and derive your own analysis from the code and execution path.`，提示行 14

  ```text
  3. Do not trust analysis written in the issue. Independently verify behavior and derive your own analysis from the code and execution path.
  ```

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `- Do not trust implementation proposals in the issue without verification`，提示行 23

  ```text
  - Do not trust implementation proposals in the issue without verification
  ```

核验：`v1.10.0`

### E066

/is 操作约束：CI 下不加 inprogress/不 assign；完整读 issue 与评论；关闭时自动摘标签

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `1. If running under CI (`CI=true`), do not add the `inprogress` label and do not assign the issue. Otherwise, add the `inprogress` label to the issue via GitHub CLI and assign the issue to the local `gh` user before analysis starts. If either action fails, report that explicitly and continue.`，提示行 9

  ```text
  1. If running under CI (`CI=true`), do not add the `inprogress` label and do not assign the issue. Otherwise, add the `inprogress` label to the issue via GitHub CLI and assign the issue to the local `gh` user before analysis starts. If either action fails, report that explicitly and continue.
  ```

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `2. Read the issue in full, including all comments and linked issues/PRs. Use fields supported by GitHub CLI, for example:`，提示行 10

  ```text
  2. Read the issue in full, including all comments and linked issues/PRs. Use fields supported by GitHub CLI, for example:
  ```

- [`.github/workflows/remove-labels-on-close.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/remove-labels-on-close.yml) — text: `// Closing an issue ends work on it and handles it if it was waiting for review. The issue gate's close keeps // untriaged: it uses the work`，提示行 17

  ```text
  // Closing an issue ends work on it and handles it if it was waiting for review. The issue gate's close keeps // untriaged: it uses the workflow token, whose changes start no workflow runs. const present = new Set((context.payload.issue.labels ?? []).map((label) => label.name)); for (const name of ['inprogress', 'untriaged'].filter((label) => present.has(label))) { await github.rest.issues.removeLabel({ owner: context.repo.owner, repo: context.repo.repo, issue_number: context.issue.number, name, }); console.log(`Removed ${name} from #${context.issue.number}`); }
  ```

核验：`v1.10.0`

### E067

issue-analysis 由 pi-analyze 标签或 staff 评论 @issuron analyze（可附 #run-on-linux/windows/mac）触发

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `# Runs the repo's /is prompt against an issue when the `pi-analyze` label is added`，提示行 1

  ```text
  # Runs the repo's /is prompt against an issue when the `pi-analyze` label is added # or when a staff member comments `@issuron analyze` anywhere on an issue.
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `issue_comment:`

  ```text
  on:   issues:     types: [labeled]   issue_comment:     types: [created]
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `const TRIGGER_RE = /@issuron\s+analyze\b/i;`

  ```text
  const ANALYZE_LABEL = 'pi-analyze';             const TRIGGER_RE = /@issuron\s+analyze\b/i;             const RUN_ON_TAG_RE = /#run-on-([a-z0-9][a-z0-9_-]*)\b/gi;
  ```

核验：`v1.10.0`

### E068

授权链：触发者须为 org staff 成员且有 admin/write；org token 缺失直接拒绝

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `const response = await fetch(`，提示行 181

  ```text
  const response = await fetch(
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `const { data } = await github.rest.repos.getCollaboratorPermissionLevel({`，提示行 224

  ```text
  const { data } = await github.rest.repos.getCollaboratorPermissionLevel({
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `if (!process.env.ORG_READ_TOKEN) {`，提示行 174

  ```text
  if (!process.env.ORG_READ_TOKEN) {
  ```

核验：`v1.10.0`

### E069

analyze：高熵目录、专用 auth.json、pi -p 跑 /is、导出 HTML+gist、回评论与接续指令、失败也导出、最后摘标签

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Create high-entropy working directory name`，提示行 267

  ```text
  - name: Create high-entropy working directory name
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Write auth.json`，提示行 332

  ```text
  - name: Write auth.json
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `# `PI_AUTH_JSON` must come from a login dedicated to this workflow. OpenAI Codex`，提示行 34

  ```text
  # `PI_AUTH_JSON` must come from a login dedicated to this workflow. OpenAI Codex
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Run pi /is`，提示行 355

  ```text
  - name: Run pi /is
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `ISSUE_ANALYSIS_MODEL: openai-codex/gpt-5.5`，提示行 264

  ```text
  ISSUE_ANALYSIS_MODEL: openai-codex/gpt-5.5
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Export session files`，提示行 487

  ```text
  - name: Export session files
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Comment with session import instructions`，提示行 571

  ```text
  - name: Comment with session import instructions
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Comment on analysis failure`，提示行 650

  ```text
  - name: Comment on analysis failure
  ```

- [`.github/workflows/issue-analysis.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/issue-analysis.yml) — text: `- name: Persist refreshed auth.json`，提示行 418

  ```text
  - name: Persist refreshed auth.json
  ```

核验：`v1.10.0`

### E070

/ir 接受 gist/分享 URL/issue/本地文件；导入时把 session 里的 CI cwd 变体重写为本地 cwd 并 switchSession

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `function parseRef(`，提示行 58

  ```text
  function parseRef(
  ```

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `async function findIssueGistId(owner: string, repo: string, issue: string): Promise<string> {`，提示行 236

  ```text
  async function findIssueGistId(owner: string, repo: string, issue: string): Promise<string> {
  ```

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `function getCwdRewriteVariants(sourceCwd: string): string［］ {`，提示行 154

  ```text
  function getCwdRewriteVariants(sourceCwd: string): string[] {
  ```

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `const ciWorkdirName = getCiWorkdirName(sourceCwd);`，提示行 207

  ```text
  const ciWorkdirName = getCiWorkdirName(sourceCwd);
  ```

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `function getPlatformContinuationNotice(sourceCwd: string): string | undefined {`，提示行 187

  ```text
  function getPlatformContinuationNotice(sourceCwd: string): string | undefined {
  ```

核验：`v1.10.0`

## 04-sdlc-reference/06-review-and-human-role.md

### E072

The One Rule：必须理解自己的代码；允许 AI 写作，禁止不理解而提交

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `**You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.`，提示行 15

  ```text
  **You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Using AI to write code is fine. Submitting AI-generated slop without understanding it is not.`，提示行 17

  ```text
  Using AI to write code is fine. Submitting AI-generated slop without understanding it is not.
  ```

核验：`v1.10.0`

### E073

agent 从仓库根运行以拾取 AGENTS.md；最终维护者决定不交给 AI

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If you use an agent, run it from the `pi` root directory so it picks up `AGENTS.md` automatically. Your agent must follow the rules and guidelines in that file.`，提示行 19

  ```text
  If you use an agent, run it from the `pi` root directory so it picks up `AGENTS.md` automatically. Your agent must follow the rules and guidelines in that file.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `### Why not let AI triage everything?`，提示行 91

  ```text
  ### Why not let AI triage everything?
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `AI can help group duplicates, summarize reports, and spot missing information. It is not trusted to make final maintainer decisions. Polished AI-generated issues can still be wrong, misleading, or expensive to investigate. Human review remains the final gate.`，提示行 93

  ```text
  AI can help group duplicates, summarize reports, and spot missing information. It is not trusted to make final maintainer decisions. Polished AI-generated issues can still be wrong, misleading, or expensive to investigate. Human review remains the final gate.
  ```

核验：`v1.10.0`

### E074

审阅缓冲：默认自动关闭、允许无回复、周末不保证审、封禁写入制度

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `This guide exists to save both sides time.`，提示行 3

  ```text
  This guide exists to save both sides time.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `### Why are new issues and PRs auto-closed?`，提示行 79

  ```text
  ### Why are new issues and PRs auto-closed?
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `### Why do some issues get no reply?`，提示行 87

  ```text
  ### Why do some issues get no reply?
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Issues submitted Friday through Sunday are not guaranteed to be reviewed.  If something is urgent, ask on Discord: https://discord.com/invite/3cU7Bz4UPx`，提示行 25

  ```text
  Issues submitted Friday through Sunday are not guaranteed to be reviewed.  If something is urgent, ask on Discord: https://discord.com/invite/3cU7Bz4UPx
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `## Blocking`，提示行 50

  ```text
  ## Blocking
  ```

核验：`v1.10.0`

### E075

AGENTS 语调：无 emoji、无套话、技术散文直接

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- No emojis in commits, issues, PR comments, or code`，提示行 6

  ```text
  - No emojis in commits, issues, PR comments, or code
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Technical prose only, be direct`，提示行 8

  ```text
  - Technical prose only, be direct
  ```

核验：`v1.10.0`

### E076

deslop：删除无当前需求的推测性抽象与防御；不为减行数换抽象、不削弱测试

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Remove speculative flexibility, configuration, extension points, and generic machinery that have no current requirement.`，提示行 19

  ```text
  - Remove speculative flexibility, configuration, extension points, and generic machinery that have no current requirement.
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Remove speculative defensive programming inside trusted code. Validate at real trust boundaries; rely on types and established invariants internally.`，提示行 20

  ```text
  - Remove speculative defensive programming inside trusted code. Validate at real trust boundaries; rely on types and established invariants internally.
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Do not keep fallback behavior for states that should be impossible. Prefer fixing the invariant or type model.`，提示行 21

  ```text
  - Do not keep fallback behavior for states that should be impossible. Prefer fixing the invariant or type model.
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Do not replace clear code with a new abstraction solely to reduce line count.`，提示行 54

  ```text
  - Do not replace clear code with a new abstraction solely to reduce line count.
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Do not weaken tests to permit simplification. Update tests only when an approved behavior change or a cleaner equivalent structure requires it.`，提示行 55

  ```text
  - Do not weaken tests to permit simplification. Update tests only when an approved behavior change or a cleaner equivalent structure requires it.
  ```

核验：`v1.10.0`

### E077

代码质量：读完整文件、非必要不用 any；单行唯一 call site 的 helper 内联（deslop 的相近判据）

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Read files in full before wide-ranging changes, before editing files you have not fully inspected, and when asked to investigate or audit. Do not rely on search snippets for broad changes.`，提示行 17

  ```text
  - Read files in full before wide-ranging changes, before editing files you have not fully inspected, and when asked to investigate or audit. Do not rely on search snippets for broad changes.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- No `any` unless absolutely necessary.`，提示行 18

  ```text
  - No `any` unless absolutely necessary.
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Inline trivial helpers, wrappers, adapters, and pass-through layers when they obscure rather than clarify behavior.`，提示行 17

  ```text
  - Inline trivial helpers, wrappers, adapters, and pass-through layers when they obscure rather than clarify behavior.
  ```

核验：`v1.10.0`

### E078

删除看似有意的功能前先问；不保留向后兼容除非用户要求

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Always ask before removing functionality or code that appears intentional.`，提示行 25

  ```text
  - Always ask before removing functionality or code that appears intentional.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- Do not preserve backward compatibility unless the user asks for it.`，提示行 26

  ```text
  - Do not preserve backward compatibility unless the user asks for it.
  ```

核验：`v1.10.0`

### E079

deslop 对重大删除设审批门：列清删什么/为什么/影响/替代并等显式批准，独立决定不打包

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `## Approval gate for significant removals`，提示行 27

  ```text
  ## Approval gate for significant removals
  ```

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `Routine, behavior-preserving cleanup does not require approval, such as inlining a single-use trivial helper, removing an unreachable branch proven impossible by the type model, or deleting newly added duplication. If uncertain whether a removal is significant, ask.`，提示行 48

  ```text
  Routine, behavior-preserving cleanup does not require approval, such as inlining a single-use trivial helper, removing an unreachable branch proven impossible by the type model, or deleting newly added duplication. If uncertain whether a removal is significant, ask.
  ```

核验：`v1.10.0`

### E080

规则与用户指令冲突时，先请求显式确认再执行

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `## User Override`，提示行 123

  ```text
  ## User Override
  ```

核验：`v1.10.0`

### E081

大改走 RFC；Philosophy 规定核心最小、非核心做成扩展、hook 点也要先讨论

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `## Where can I learn about plans?`，提示行 99

  ```text
  ## Where can I learn about plans?
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `## Philosophy`，提示行 5

  ```text
  ## Philosophy
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `First things first: **pi's core is minimal**.`，提示行 7

  ```text
  First things first: **pi's core is minimal**.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.`，提示行 9

  ```text
  If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.
  ```

核验：`v1.10.0`

### E082

/wr 收尾步骤与固定免责行；只提交本会话文件

- [`.pi/prompts/wr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/wr.md) — text: `- If the conversation already mentions a GitHub issue or PR, use that existing context.`，提示行 12

  ```text
  - If the conversation already mentions a GitHub issue or PR, use that existing context.
  ```

- [`.pi/prompts/wr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/wr.md) — text: `- Never stage unrelated files.`，提示行 35

  ```text
  - Never stage unrelated files.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `- End every AI-posted comment with the AI-generated disclaimer line specified by the originating prompt (e.g. `This comment is AI-generated by `/wr``).`，提示行 92

  ```text
  - End every AI-posted comment with the AI-generated disclaimer line specified by the originating prompt (e.g. `This comment is AI-generated by `/wr``).
  ```

核验：`v1.10.0`

## 02-extension-development/03-extension-points-map.md

### E083

三种资源判别：扩展=可执行行为；skill=指令+资产；prompt template=固定命令

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `Extensions are TypeScript modules that extend Pi's behavior. They can subscribe to lifecycle events, register custom tools callable by the LLM, add commands, and more.`，提示行 3

  ```text
  Extensions are TypeScript modules that extend Pi's behavior. They can subscribe to lifecycle events, register custom tools callable by the LLM, add commands, and more.
  ```

- [`packages/coding-agent/docs/skills.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/skills.md) — text: `Use a skill when a workflow needs more context than a prompt template but does not need a new executable integration point. Skills can bundle scripts, references, and assets alongside their instructions.`，提示行 5

  ```text
  Use a skill when a workflow needs more context than a prompt template but does not need a new executable integration point. Skills can bundle scripts, references, and assets alongside their instructions.
  ```

- [`packages/coding-agent/docs/prompt-templates.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/prompt-templates.md) — text: `Prompt templates turn Markdown files into reusable `/` commands. Use one when you want to reuse the same prompt without adding executable behavior or a larger set of supporting instructions.`，提示行 3

  ```text
  Prompt templates turn Markdown files into reusable `/` commands. Use one when you want to reuse the same prompt without adding executable behavior or a larger set of supporting instructions.
  ```

核验：`v1.10.0`

### E084

集成点表列全可注册能力；另有 tool namespace、prepareLoadout、registerToolRenderer 与 named actions 可重绑

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: ``namespace: { name, aliases, description, instructions }` groups related tools, as MCP servers do. Codemode lists a name`，提示行 2799

  ```text
  `namespace: { name, aliases, description, instructions }` groups related tools, as MCP servers do. Codemode lists a namespace in one line with its `description`. `instructions` holds longer usage guidance; it is not listed, and codemode scripts see it with `api(name)` (when short) and `describeNamespace(name)`. `aliases` are other names scripts may look the namespace up by, for example the server name `docs` for `mcp__docs`; a name and the same name as a script identifier (`my-docs`, `my_docs`) match alike.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `A tool that orchestrates other tools can adjust what the model sees while it is active with `prepareLoadout(loadout)`. I`，提示行 2817

  ```text
  A tool that orchestrates other tools can adjust what the model sees while it is active with `prepareLoadout(loadout)`. It runs whenever the active tools change and receives the declared tools, the callable tools, and every registered tool with its exposure, namespace, and prompt guidelines.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `Tools can provide `renderCall` and `renderResult` for custom TUI display. See ［tui.md］(tui.md) for the full component AP`，提示行 2556

  ```text
  Tools can provide `renderCall` and `renderResult` for custom TUI display. See [tui.md](tui.md) for the full component API and [tool-execution.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/modes/interactive/components/tool-execution.ts) for how tool rows are composed.
  ```

- [`packages/coding-agent/docs/keybindings.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/keybindings.md) — text: `Pi exposes named actions, such as `app.session.new`, that can be assigned keybindings. You can change default assignment`，提示行 3

  ```text
  Pi exposes named actions, such as `app.session.new`, that can be assigned keybindings. You can change default assignments or bind unassigned actions in Pi's [user configuration](configuration.md#agent-directory).
  ```

核验：`v1.10.0`

### E085

四个专题面：MCP 连接、codemode 沙箱、自定义 provider、虚拟模型路由

- [`packages/coding-agent/docs/mcp.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/mcp.md) — text: `Pi connects to ［Model Context Protocol］(https://modelcontextprotocol.io) servers over stdio or streamable HTTP and makes their tools and resources available to the model.`，提示行 3

  ```text
  Pi connects to [Model Context Protocol](https://modelcontextprotocol.io) servers over stdio or streamable HTTP and makes their tools and resources available to the model.
  ```

- [`packages/coding-agent/docs/codemode.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/codemode.md) — text: `The `codemode` tool lets the model write a JavaScript script that calls pi's other tools and runs non-LLM models, such as decision models an`，提示行 3

  ```text
  The `codemode` tool lets the model write a JavaScript script that calls pi's other tools and runs non-LLM models, such as decision models and image models. Only the script's output reaches the model, so a script can run calls in parallel and filter large results before the model sees them. To turn it on, see [Enable codemode](cli.md#enable-codemode).
  ```

- [`packages/coding-agent/docs/custom-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/custom-provider.md) — text: `A provider extension connects Pi to a model service that needs custom authentication, model discovery, request handling, or streaming. If the service already speaks a supported API, configure it in `models.json` instead.`，提示行 3

  ```text
  A provider extension connects Pi to a model service that needs custom authentication, model discovery, request handling, or streaming. If the service already speaks a supported API, configure it in `models.json` instead.
  ```

- [`packages/coding-agent/docs/virtual-models.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/virtual-models.md) — text: `A virtual model is a selectable model that picks a physical model for each request. Use one to route by task, cost, or conversation state. For example, a router can send quick questions to a small model and hard problems to a large one, while the user selects a single model.`，提示行 3

  ```text
  A virtual model is a selectable model that picks a physical model for each request. Use one to route by task, cost, or conversation state. For example, a router can send quick questions to a small model and hard problems to a large one, while the user selects a single model.
  ```

核验：`v1.10.0`

### E086

themes 是最轻的 JSON 配色面；package 是四类资源+主题的运输容器

- [`packages/coding-agent/docs/themes.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/themes.md) — text: `Themes control the colors Pi uses in interactive mode and HTML exports. Pi includes the `system`, `dark`, and `light` themes. You can select one theme, follow your terminal's light or dark appearance, or create your own palette.`，提示行 3

  ```text
  Themes control the colors Pi uses in interactive mode and HTML exports. Pi includes the `system`, `dark`, and `light` themes. You can select one theme, follow your terminal's light or dark appearance, or create your own palette.
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Pi packages install and distribute extensions, skills, prompt templates, and themes as one unit. Use a package when a customization should be shared through npm or git, or when several resources belong together.`，提示行 3

  ```text
  Pi packages install and distribute extensions, skills, prompt templates, and themes as one unit. Use a package when a customization should be shared through npm or git, or when several resources belong together.
  ```

核验：`v1.10.0`

### E087

核心不含权限系统：以启动用户/进程权限运行；安全靠运行环境隔离与只装可信来源

- [`README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/README.md) — text: `Pi does not include a built-in permission system for restricting filesystem, process, network, or credential access. By default, it runs with the permissions of the user and process that launched it.`，提示行 90

  ```text
  Pi does not include a built-in permission system for restricting filesystem, process, network, or credential access. By default, it runs with the permissions of the user and process that launched it.
  ```

- [`packages/coding-agent/docs/security.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/security.md) — text: `Treat model-generated commands and code as untrusted. Pi can read, change, and execute files with the permissions of the account that started it, and it does not ask for approval before every tool call. Extensions, package installers, language servers, and other child processes run with those same permissions unless an operating-system or virtualization boundary restricts them.`，提示行 3

  ```text
  Treat model-generated commands and code as untrusted. Pi can read, change, and execute files with the permissions of the account that started it, and it does not ask for approval before every tool call. Extensions, package installers, language servers, and other child processes run with those same permissions unless an operating-system or virtualization boundary restricts them.
  ```

- [`packages/coding-agent/docs/security.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/security.md) — text: `Files, comments, instructions, command output, and model responses can steer the model through prompt injection. Project trust controls which project resources load at startup, but it does not make that content or the resulting actions safe.`，提示行 5

  ```text
  Files, comments, instructions, command output, and model responses can steer the model through prompt injection. Project trust controls which project resources load at startup, but it does not make that content or the resulting actions safe.
  ```

- [`packages/coding-agent/docs/containerization.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/containerization.md) — text: `Use an isolated environment to limit the files, credentials, processes, and network services that generated commands can access or affect.`，提示行 3

  ```text
  Use an isolated environment to limit the files, credentials, processes, and network services that generated commands can access or affect.
  ```

- [`SECURITY.md`](https://github.com/earendil-works/pi/blob/v1.10.0/SECURITY.md) — text: `Pi treats the local user account and files writable by that account as inside`，提示行 11

  ```text
  Pi treats the local user account and files writable by that account as inside
  ```

- [`SECURITY.md`](https://github.com/earendil-works/pi/blob/v1.10.0/SECURITY.md) — text: `Pi relies on users installing trustworthy extensions and loading trustworthy`，提示行 19

  ```text
  Pi relies on users installing trustworthy extensions and loading trustworthy
  ```

核验：`v1.10.0`

## 03-repo-harness/04-session-inspectability.md

### E088

JSONL 合同：每行一个对象、id/parentId 成树；header 带版本与 cwd，当前版本 3 且旧版自动迁移；prompt/工具变化走 system 消息；compaction 存摘要与 firstKeptEntryId

- [`packages/coding-agent/docs/session-format.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/session-format.md) — text: `Sessions are stored as JSONL (JSON Lines) files. Each line is a JSON object with a `type` field. Session entries form a tree structure via `id`/`parentId` fields, enabling in-place branching without creating new files.`，提示行 3

  ```text
  Sessions are stored as JSONL (JSON Lines) files. Each line is a JSON object with a `type` field. Session entries form a tree structure via `id`/`parentId` fields, enabling in-place branching without creating new files.
  ```

- [`packages/coding-agent/docs/session-format.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/session-format.md) — text: `### SessionHeader`，提示行 64

  ```text
  ### SessionHeader
  ```

- [`packages/coding-agent/docs/session-format.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/session-format.md) — text: `Sessions have a version field in the header:`，提示行 24

  ```text
  Sessions have a version field in the header:
  ```

- [`packages/coding-agent/docs/session-format.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/session-format.md) — text: `A message in the conversation. The `message` field contains an `AgentMessage`. System messages carry the prompt and tool loadout: the first request of a session persists one with every prompt section and tool declaration, and later changes persist as system messages that patch `sections` by name (`null` removes one) and list `toolsAdded`/`toolsRemoved`. Replaying them in order yields the current prompt and tools; there is no separate prompt state entry.`，提示行 80

  ```text
  A message in the conversation. The `message` field contains an `AgentMessage`. System messages carry the prompt and tool loadout: the first request of a session persists one with every prompt section and tool declaration, and later changes persist as system messages that patch `sections` by name (`null` removes one) and list `toolsAdded`/`toolsRemoved`. Replaying them in order yields the current prompt and tools; there is no separate prompt state entry.
  ```

- [`packages/coding-agent/docs/session-format.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/session-format.md) — text: `### CompactionEntry`，提示行 123

  ```text
  ### CompactionEntry
  ```

核验：`v1.10.0`

### E089

接续命令面：--continue/--resume、/resume /new、/tree /fork /clone、/compact、/import /export、/share；--no-session 与 --session-dir

- [`packages/coding-agent/docs/sessions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sessions.md) — text: `pi --continue`，提示行 10

  ```text
  pi --continue
  ```

- [`packages/coding-agent/docs/sessions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sessions.md) — text: `| `/tree` | Moves within the current session file | Related alternatives should stay together |`，提示行 26

  ```text
  | `/tree` | Moves within the current session file | Related alternatives should stay together |
  ```

- [`packages/coding-agent/docs/sessions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sessions.md) — text: `Use `/export` to write the current session as HTML or JSONL. Use `/share` to upload it and get a viewer link. By default, Pi uses a Radius artifact when Radius authentication is configured; otherwise, it uses a private GitHub gist. Set ［`sessionShareDestination`］(settings.md#sessions-and-context) to `gist` or `radius` to force one destination.`，提示行 58

  ```text
  Use `/export` to write the current session as HTML or JSONL. Use `/share` to upload it and get a viewer link. By default, Pi uses a Radius artifact when Radius authentication is configured; otherwise, it uses a private GitHub gist. Set [`sessionShareDestination`](settings.md#sessions-and-context) to `gist` or `radius` to force one destination.
  ```

- [`packages/coding-agent/docs/sessions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sessions.md) — text: `By default, Pi stores sessions under `~/.pi/agent/sessions/`, grouped by working directory. Use `--session-dir`, `PI_CODING_AGENT_SESSION_DIR`, or the `sessionDir` setting to choose another location. The CLI option has highest precedence.`，提示行 50

  ```text
  By default, Pi stores sessions under `~/.pi/agent/sessions/`, grouped by working directory. Use `--session-dir`, `PI_CODING_AGENT_SESSION_DIR`, or the `sessionDir` setting to choose another location. The CLI option has highest precedence.
  ```

- [`packages/coding-agent/docs/slash-commands.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/slash-commands.md) — text: `| `/compact ［instructions］` | Compact the current context, optionally with custom instructions |`，提示行 30

  ```text
  | `/compact [instructions]` | Compact the current context, optionally with custom instructions |
  ```

- [`packages/coding-agent/docs/slash-commands.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/slash-commands.md) — text: `| `/import <path>` |`，提示行 31

  ```text
  | `/import <path>` | Import a JSONL session, preserving its ID and working directory |
  ```

核验：`v1.10.0`

### E090

/ir 把 CI 高熵目录的会话取回，重写 cwd、装入当前 session 目录并切换；跨平台时注入说明消息

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `The session ran in another checkout (the CI job's high-entropy directory`，提示行 5

  ```text
  The session ran in another checkout (the CI job's high-entropy directory, or a  * research VM); this command rewrites the recorded cwd to the local checkout,
  ```

- [`.pi/extensions/import-repro.ts`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/extensions/import-repro.ts) — text: `return "This session was continued on a non-Windows machine; paths are now Unix style.";`，提示行 192

  ```text
  return "This session was continued on a non-Windows machine; paths are now Unix style.";
  ```

核验：`v1.10.0`

### E091

作者把日常工作会话发布为公开数据集，README 邀请 OSS 工作者同样分享

- [`README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/README.md) — text: `I regularly publish my own `pi-mono` work sessions here:`，提示行 194

  ```text
  I regularly publish my own `pi-mono` work sessions here:
  ```

- [`README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/README.md) — text: `- ［badlogicgames/pi-mono on Hugging Face］(https://huggingface.co/datasets/badlogicgames/pi-mono)`，提示行 196

  ```text
  - [badlogicgames/pi-mono on Hugging Face](https://huggingface.co/datasets/badlogicgames/pi-mono)
  ```

核验：`v1.10.0`

## 03-repo-harness/02-prompts-as-procedural-contracts.md

### E092

prompt template 机制：文件名即命令名，支持 $ARGUMENTS/$@ 等替换

- [`packages/coding-agent/docs/prompt-templates.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/prompt-templates.md) — text: `The filename becomes the command name, so this template is available as `/review`. The `description` appears in command completion. If it is omitted, Pi uses the first non-empty line.`，提示行 19

  ```text
  The filename becomes the command name, so this template is available as `/review`. The `description` appears in command completion. If it is omitted, Pi uses the first non-empty line.
  ```

- [`packages/coding-agent/docs/prompt-templates.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/prompt-templates.md) — text: `Templates support these substitutions:`，提示行 38

  ```text
  Templates support these substitutions:
  ```

核验：`v1.10.0`

### E093

/is：不信 issue 分析、只提议不实现；CI 下不加标签不认领

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `3. Do not trust analysis written in the issue. Independently verify behavior and derive your own analysis from the code and execution path.`，提示行 14

  ```text
  3. Do not trust analysis written in the issue. Independently verify behavior and derive your own analysis from the code and execution path.
  ```

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `Do NOT implement unless explicitly asked. Analyze and propose only.`，提示行 28

  ```text
  Do NOT implement unless explicitly asked. Analyze and propose only.
  ```

- [`.pi/prompts/is.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/is.md) — text: `1. If running under CI (`CI=true`), do not add the `inprogress` label and do not assign the issue. Otherwise, add the `inprogress` label to the issue via GitHub CLI and assign the issue to the local `gh` user before analysis starts. If either action fails, report that explicitly and continue.`，提示行 9

  ```text
  1. If running under CI (`CI=true`), do not add the `inprogress` label and do not assign the issue. Otherwise, add the `inprogress` label to the issue via GitHub CLI and assign the issue to the local `gh` user before analysis starts. If either action fails, report that explicitly and continue.
  ```

核验：`v1.10.0`

### E094

/pr：不切分支、不 checkout，只读 diff 与相关文件；不检查 changelog

- [`.pi/prompts/pr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/pr.md) — text: `4. Analyze the PR diff without checking out or switching to the PR branch. Use `gh pr diff`, `gh pr view`, `gh api`, and local main-branch files; if PR file contents are needed, use fetched refs with `git show <ref>:<path>` or temporary files. Read all relevant code files in full with no truncation and compare against the diff. Do not fetch PR file blobs unless a file is missing on main or the diff context is insufficient. Include related code paths that are not in the diff but are required to validate behavior.`，提示行 11

  ```text
  4. Analyze the PR diff without checking out or switching to the PR branch. Use `gh pr diff`, `gh pr view`, `gh api`, and local main-branch files; if PR file contents are needed, use fetched refs with `git show <ref>:<path>` or temporary files. Read all relevant code files in full with no truncation and compare against the diff. Do not fetch PR file blobs unless a file is missing on main or the diff context is insufficient. Include related code paths that are not in the diff but are required to validate behavior.
  ```

- [`.pi/prompts/pr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/pr.md) — text: `5. Do not check for a changelog entry. Per CONTRIBUTING.md, contributor PRs must not edit `CHANGELOG.md` — the maintainer adds the entry when merging.`，提示行 12

  ```text
  5. Do not check for a changelog entry. Per CONTRIBUTING.md, contributor PRs must not edit `CHANGELOG.md` — the maintainer adds the entry when merging.
  ```

核验：`v1.10.0`

### E095

/wr：固定免责行；单 issue 时 push 后以 completed 关闭，使 issue-close 工作流运行；仅目标分支非 main 时才跳过 changelog

- [`.pi/prompts/wr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/wr.md) — text: `This comment is AI-generated by `/wr``，提示行 22

  ```text
  This comment is AI-generated by `/wr`
  ```

- [`.pi/prompts/wr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/wr.md) — text: `7. If this task is tied to exactly one GitHub issue, explicitly close that issue with reason `completed` after the push so the issue-close workflows in `.github/` run. This applies to issues only, not PRs.`，提示行 28

  ```text
  7. If this task is tied to exactly one GitHub issue, explicitly close that issue with reason `completed` after the push so the issue-close workflows in `.github/` run. This applies to issues only, not PRs.
  ```

- [`.pi/prompts/wr.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/wr.md) — text: `- Skip the changelog only when the work targets a branch other than `main`. Feature branches, worktrees, and PRs that target `main` get changelog entries.`，提示行 41

  ```text
  - Skip the changelog only when the work targets a branch other than `main`. Feature branches, worktrees, and PRs that target `main` get changelog entries.
  ```

核验：`v1.10.0`

### E096

/deslop：删除无当前需求的推测性抽象

- [`.pi/prompts/deslop.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/deslop.md) — text: `- Remove speculative flexibility, configuration, extension points, and generic machinery that have no current requirement.`，提示行 19

  ```text
  - Remove speculative flexibility, configuration, extension points, and generic machinery that have no current requirement.
  ```

核验：`v1.10.0`

### E097

/sa：不发布/不改状态/不请求 CVE 除非用户同意或草稿 request_cve；评论不可得时明说、绝不假装读过

- [`.pi/prompts/sa.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/sa.md) — text: `Use `gh` for all GitHub operations. Do not publish the advisory, change its state, or request a CVE unless the user explicitly agrees or the draft markdown explicitly says `request_cve: true`.`，提示行 7

  ```text
  Use `gh` for all GitHub operations. Do not publish the advisory, change its state, or request a CVE unless the user explicitly agrees or the draft markdown explicitly says `request_cve: true`.
  ```

- [`.pi/prompts/sa.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/sa.md) — text: `GitHub does not expose repository security advisory comments/discussion through the documented REST OpenAPI schema or public GraphQL schema. A 404 from guessed API endpoints such as `api.github.com/repos/.../security-advisories/<GHSA>/comments`, `.../timeline`, or `.../events` is expected and is not, by itself, an auth failure. Do not use a browser session, browser cookies, or cookie extraction to fetch advisory comments. Instead, clearly tell the user that advisory comments were not included and that they can paste any relevant comments if they want them considered.`，提示行 9

  ```text
  GitHub does not expose repository security advisory comments/discussion through the documented REST OpenAPI schema or public GraphQL schema. A 404 from guessed API endpoints such as `api.github.com/repos/.../security-advisories/<GHSA>/comments`, `.../timeline`, or `.../events` is expected and is not, by itself, an auth failure. Do not use a browser session, browser cookies, or cookie extraction to fetch advisory comments. Instead, clearly tell the user that advisory comments were not included and that they can paste any relevant comments if they want them considered.
  ```

- [`.pi/prompts/sa.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/sa.md) — text: `- Never pretend comments were read.`，提示行 32

  ```text
  - Never pretend comments were read.
  ```

核验：`v1.10.0`

### E098

/cl：跨包把 ai/agent/tui 的用户可见变更复制到 coding-agent；在 [Unreleased] 顶部插入 New Features

- [`.pi/prompts/cl.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/cl.md) — text: `Changes in `ai`, `agent` or `tui` that affect end users should be duplicated to `coding-agent` changelog, since coding-agent is the user-facing package that depends on them.`，提示行 31

  ```text
  Changes in `ai`, `agent` or `tui` that affect end users should be duplicated to `coding-agent` changelog, since coding-agent is the user-facing package that depends on them.
  ```

- [`.pi/prompts/cl.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/cl.md) — text: `- Insert a `### New Features` section at the start of `## ［Unreleased］` in `packages/coding-agent/CHANGELOG.md`.`，提示行 34

  ```text
  - Insert a `### New Features` section at the start of `## [Unreleased]` in `packages/coding-agent/CHANGELOG.md`.
  ```

核验：`v1.10.0`

### E099

/dup：查重复的三步检索、同症状同因判据、草稿评论与 AI 披露、禁止 post/label/close

- [`.pi/prompts/dup.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/prompts/dup.md) — text: `description: Find potential duplicates of a GitHub issue`，提示行 2

  ```text
  description: Find potential duplicates of a GitHub issue
  ```

核验：`v1.10.0`

## 02-extension-development/04-monorepo-taxonomy.md

### E100

根 README 包表列出 7 个包（chord/pi-telemetry/pi-ai/pi-durable/pi-agent-core/pi-coding-agent/pi-tui）；chord 是跨进程对象运行时（contracts/documents/store/links/plugins/HTTP/workers/clients），durable 是可重开续接的持久运行时（带 Experimental 横幅）

- [`README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/README.md) — text: `| **［@earendil-works/chord］(packages/chord)** | Object runtime for apps across processes: contracts, documents, a store, links, plugins with`，提示行 78

  ```text
  | **[@earendil-works/chord](packages/chord)** | Object runtime for apps across processes: contracts, documents, a store, links, plugins with hot reload, HTTP, workers, web and terminal clients |
  ```

- [`README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/README.md) — text: `| **［@earendil-works/pi-tui］(packages/tui)** | Terminal UI library with differential rendering |`，提示行 84

  ```text
  | **[@earendil-works/pi-tui](packages/tui)** | Terminal UI library with differential rendering |
  ```

- [`packages/chord/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/chord/README.md) — text: `Chord builds applications out of **objects** that live in several processes (a server, workers, browser tabs) and keep running while their p`，提示行 3

  ```text
  Chord builds applications out of **objects** that live in several processes (a server, workers, browser tabs) and keep running while their plugins are **reloaded**. - An **object type** is a contract: a name, params that select the instance, the host it lives on, its members (state and methods) and a version. Contracts are runtime values described with JSON Schema, written with the builders of `@earendil-works/pi-schema`. - A **facet** is a plugin's declarations for one host: the types it serves and its contributions to registries. A factory only declares; Chord activates. - Everyone gets a **reference**, never the object. A reference is live and hydrated once its `get` resolves, works the same locally and across links, and keeps its object alive. - **Documents** are named JSON values an object owns, written in transactions and persisted in Chord's store; **derives** compute values from watchables; **jobs** are owned work that outlives the call that started it.
  ```

- [`packages/durable/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/README.md) — text: `> **Experimental.** The API changes without notice between releases.`，提示行 3

  ```text
  > **Experimental.** The API changes without notice between releases.  A durable agent harness. Conversations, model turns, tool calls, and your own state are committed to storage before anything is shown. If the process dies mid-turn, reopening the storage picks the work up where it stopped
  ```

核验：`v1.10.0`

### E101

chord 依赖 pi-schema 与 pi-telemetry；telemetry 为 ai/chord/durable 共用横切层；durable 依赖 chord、pi-ai、pi-codemode、pi-schema 与 pi-telemetry（内部包全部精确 pin 同一 release 版本）

- [`packages/chord/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/chord/package.json) — pin: `@earendil-works/pi-schema`
- [`packages/chord/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/chord/package.json) — pin: `@earendil-works/pi-telemetry`
- [`packages/ai/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/package.json) — pin: `@earendil-works/pi-telemetry`
- [`packages/durable/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/package.json) — pin: `@earendil-works/chord`
- [`packages/durable/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/package.json) — pin: `@earendil-works/pi-ai`
- [`packages/durable/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/package.json) — pin: `@earendil-works/pi-codemode`
- [`packages/durable/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/package.json) — pin: `@earendil-works/pi-schema`
- [`packages/durable/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/durable/package.json) — pin: `@earendil-works/pi-telemetry`
核验：`v1.10.0`

### E102

codemode/mcp/env/schema/evals 五包不在根 README 表中：前四个为公开 npm 发布包，evals 为私有包；其中 pi-schema 为零运行时依赖的无 eval JSON Schema 校验底座（被 ai/agent/chord/coding-agent/durable/mcp 六包依赖，codemode 仅依赖 quickjs-wasi）；pi-mcp README 虽仍称不依赖其他 pi 包，但 v1.10.0 的 package.json 实际在 dependencies 中声明了 @earendil-works/pi-schema（供 ./config-schema 使用，根入口仅类型导入）

- [`packages/codemode/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/codemode/README.md) — text: `Runs model-written JavaScript in a QuickJS VM (compiled to WebAssembly) where the only capability is calling injected tools. Nested tool calls never enter the LLM context; only the script's output and return value do.`，提示行 3

  ```text
  Runs model-written JavaScript in a QuickJS VM (compiled to WebAssembly) where the only capability is calling injected tools. Nested tool calls never enter the LLM context; only the script's output and return value do.
  ```

- [`packages/codemode/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/codemode/package.json) — pin: `quickjs-wasi`

  ```text
  "dependencies": { 		"quickjs-wasi": "3.6.2" 	},
  ```

- [`packages/mcp/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/mcp/README.md) — text: `A small, standalone Model Context Protocol client. It does not depend on the official MCP SDK or other pi packages.`，提示行 3

  ```text
  A small, standalone Model Context Protocol client. It does not depend on the official MCP SDK or other pi packages.
  ```

- [`packages/mcp/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/mcp/package.json) — pin: `@earendil-works/pi-schema`
- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `// The config schema's builders load only through ./config-schema: the root imports its types, never its values.`

  ```text
  // The config schema's builders load only through ./config-schema: the root imports its types, never its values. 		// The root's 18 files: the client, its transports and protocol, the config validator, and the tool helpers. 		".": { maxFiles: 18, forbid: ["packages/schema/src/", "mcp/src/config-schema.ts"] },
  ```

- [`packages/env/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/env/README.md) — text: `Remote execution environments for ［Pi Durable］(../durable): an agent's tools run on another machine, usually over SSH,`，提示行 3

  ```text
  Remote execution environments for [Pi Durable](../durable): an agent's tools run on another machine, usually over SSH,
  ```

- [`packages/schema/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/schema/README.md) — text: `JSON Schema builders and validation without `eval`. A schema compiles once into plain closures`

  ```text
  JSON Schema builders and validation without `eval`. A schema compiles once into plain closures, so it checks values at close to the speed of validators that generate code, also under a strict Content Security Policy, and needs no dependencies.
  ```

- [`packages/schema/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/schema/package.json) — text: `"description": "JSON Schema validation without eval: drafts 2020-12 and 7, compiled into plain closures",`

  ```text
  "name": "@earendil-works/pi-schema", 	"version": "1.10.0", 	"description": "JSON Schema validation without eval: drafts 2020-12 and 7, compiled into plain closures",
  ```

- [`packages/evals/package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/evals/package.json) — text: `"name": "@earendil-works/pi-evals",`

  ```text
  "name": "@earendil-works/pi-evals", 	"version": "1.10.0", 	"private": true,
  ```

核验：`v1.10.0`

### E103

client/protocol/server 三包已删除，不再发布

- `packages/client`：**v1.10.0 起不存在**
- `packages/protocol`：**v1.10.0 起不存在**
- `packages/server`：**v1.10.0 起不存在**
核验：`v1.10.0`

### E104

宿主向扩展提供五个包（pi-ai/pi-agent-core/pi-coding-agent/pi-tui/typebox），扩展须声明为 peerDependencies 且不打包

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Pi supplies these packages to extensions and skills:`

  ```text
  Pi supplies these packages to extensions and skills:  - `@earendil-works/pi-ai` - `@earendil-works/pi-agent-core` - `@earendil-works/pi-coding-agent` - `@earendil-works/pi-tui` - `typebox`
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.`，提示行 88

  ```text
  Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.
  ```

核验：`v1.10.0`

### E105

lockstep：所有公开包同一版本，sync-versions 校验集合唯一

- [`scripts/sync-versions.js`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/sync-versions.js) — text: `const versions = new Set(publishedPackages.map((pkg) => pkg.data.version));`

  ```text
  const versions = new Set(publishedPackages.map((pkg) => pkg.data.version)); if (versions.size > 1) { 	console.error("\nERROR: Not all non-private packages have the same version.");
  ```

核验：`v1.10.0`

## 03-repo-harness/03-repo-skills.md

### E106

skill 启动时只把 name/description/path 放进系统提示，完整指令按需加载；描述同时写做什么与何时用

- [`packages/coding-agent/docs/skills.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/skills.md) — text: `At startup, Pi scans configured skill locations and adds each skill’s name, description, and path to the system prompt. It does not add the full instructions.`，提示行 43

  ```text
  At startup, Pi scans configured skill locations and adds each skill’s name, description, and path to the system prompt. It does not add the full instructions.
  ```

- [`packages/coding-agent/docs/skills.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/skills.md) — text: `The description determines when the model considers loading the skill. State both what the skill does and when it applies. Avoid descriptions such as “Helps with PDFs,” which do not provide enough routing information.`，提示行 37

  ```text
  The description determines when the model considers loading the skill. State both what the skill does and when it applies. Avoid descriptions such as “Helps with PDFs,” which do not provide enough routing information.
  ```

核验：`v1.10.0`

### E107

github-work 不承载流程，路由到 is/pr/wr 三个 prompt 模板

- [`.pi/skills/github-work.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/github-work.md) — text: `The repo's prompt templates in `.pi/prompts/` (two directories above this skill) define the workflow.`

  ```text
  The repo's prompt templates in `.pi/prompts/` (two directories above this skill) define the workflow. Read the matching template in full and follow it.
  ```

- [`.pi/skills/github-work.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/github-work.md) — text: `| Investigate, analyze, or fix an issue | `.pi/prompts/is.md` |`

  ```text
  | Request | Template | |---|---| | Investigate, analyze, or fix an issue | `.pi/prompts/is.md` | | Review a pull request | `.pi/prompts/pr.md` | | Wrap up issue or PR work: changelog, final comment, commit, push, close | `.pi/prompts/wr.md` |
  ```

核验：`v1.10.0`

### E108

add-llm-provider 是有序 7 步检查单：核心类型（KnownProvider/KnownApi/ApiOptionsMap）→ API 实现与懒包装（src/api/<api-id>.ts + .lazy.ts 经 lazyApi() 注册到 src/compat.ts）→ 模型目录（catalog/providers/<id>.ts 的 defineProvider() 与 generate-models）→ Provider 工厂与认证（createProvider、src/providers/all.ts、src/env-api-keys.ts）→ 测试矩阵（packages/ai/test/）→ coding-agent 接线（model-resolver.ts、args.ts、docs/providers.md）→ 文档（packages/ai/README.md、CHANGELOG.md）

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `A new provider touches multiple files. Work through these steps in order.`，提示行 8

  ```text
  A new provider touches multiple files. Work through these steps in order.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `## 1. Core Types (`packages/ai/src/types.ts`)`，提示行 10

  ```text
  ## 1. Core Types (`packages/ai/src/types.ts`)  - Add the provider name to the `KnownProvider` union. - Only for a new API: add the API identifier to `KnownApi` (e.g. `"bedrock-converse-stream"`) and its options type to `ApiOptionsMap`.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `- Add a lazy wrapper `src/api/<api-id>.lazy.ts` (`<name>Api()` via `lazyApi()`) so providers can reference the implementation without importing its SDK.`，提示行 22

  ```text
  - Add a lazy wrapper `src/api/<api-id>.lazy.ts` (`<name>Api()` via `lazyApi()`) so providers can reference the implementation without importing its SDK. - Register the lazy wrapper in the builtin API list in `src/compat.ts`.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `## 3. Model Catalog (`packages/ai/catalog/providers/<id>.ts`)`，提示行 26

  ```text
  ## 3. Model Catalog (`packages/ai/catalog/providers/<id>.ts`)  - Add a provider definition with `defineProvider()` and register it in `catalog/providers/index.ts`. Read `packages/ai/catalog/README.md` first. - For a models.dev provider, use `modelsDevModels()`; set compat defaults per API in `compat` and provider-specific behavior in `finalize`. - Regenerate with `npm run generate-models` in `packages/ai`. This writes the stable catalog wrapper `src/providers/<id>.models.ts` (exporting `<ID>_MODELS`) that the provider factory imports, and updates `src/models.generated.ts`.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `- Create `src/providers/<id>.ts` exporting `<id>Provider()`, which calls `createProvider({ id, name, baseUrl, auth, models, api })`.`，提示行 34

  ```text
  - Create `src/providers/<id>.ts` exporting `<id>Provider()`, which calls `createProvider({ id, name, baseUrl, auth, models, api })`. `name` is the display name shown by `/login` and related UI. See `deepseek.ts` for a minimal example. - Auth: `envApiKeyAuth()` for standard API keys, a custom `ApiKeyAuth` for ambient credentials (AWS profiles, ADC), `lazyOAuth()` where an OAuth flow exists. - Pass the lazy API wrapper (e.g. `openAICompletionsApi()`) as `api`; do not statically import API implementation modules. - Register the factory in `src/providers/all.ts`. - Add the env var to `src/env-api-keys.ts` so the compat `getEnvApiKey()` finds it.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `- For `cross-provider-handoff.test.ts`, add at least one provider/model pair. If the provider exposes multiple model families (e.g. GPT and Claude), add at least one pair per family.`，提示行 44

  ```text
  - For `cross-provider-handoff.test.ts`, add at least one provider/model pair. If the provider exposes multiple model families (e.g. GPT and Claude), add at least one pair per family.
  ```

- [`.pi/skills/add-llm-provider.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/add-llm-provider.md) — text: `## 6. Coding Agent (`packages/coding-agent/`)`，提示行 47

  ```text
  ## 6. Coding Agent (`packages/coding-agent/`)  - `src/core/model-resolver.ts`: add default model ID to `defaultModelPerProvider`. - `src/cli/args.ts`: add env var documentation. - `docs/providers.md`: add setup instructions, env var, and `auth.json` key.  ## 7. Documentation  - `packages/ai/README.md`: add to providers table, document options/auth, add env vars. - `packages/ai/CHANGELOG.md`: add entry under `## [Unreleased]`.
  ```

核验：`v1.10.0`

### E109

interactive-testing 给 tmux 配方；release smoke 必须提交真实 prompt 并等模型回复

- [`.pi/skills/interactive-testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/interactive-testing.md) — text: `tmux new-session -d -s pi-test -x 80 -y 24`，提示行 11

  ```text
  tmux new-session -d -s pi-test -x 80 -y 24
  ```

- [`.pi/skills/interactive-testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/interactive-testing.md) — text: `For release smoke tests, start the tmux session with `-c /tmp` and replace `./pi-test.sh` with the absolute path to the release binary. Test both Node and Bun binaries separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test.`，提示行 19

  ```text
  For release smoke tests, start the tmux session with `-c /tmp` and replace `./pi-test.sh` with the absolute path to the release binary. Test both Node and Bun binaries separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test.
  ```

核验：`v1.10.0`

### E110

release：lockstep、仓外本地 smoke、tag 后不重跑脚本；smoke 未过是 blocker 除非用户显式接受风险

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `**Lockstep versioning**: all packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.`，提示行 10

  ```text
  **Lockstep versioning**: all packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `2. **Local smoke test**: build an unpublished release and smoke test from outside the repo (so it can't resolve workspace files):`，提示行 14

  ```text
  2. **Local smoke test**: build an unpublished release and smoke test from outside the repo (so it can't resolve workspace files):
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `The release script pins the newest published model catalog for Nix (`nix/model-catalog.json`) and builds the checkout with it as the Nix build does (it fails if that catalog predates main's model changes; publish one first), bumps all package versions, updates changelogs, regenerates release artifacts, runs `npm run check`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, adds fresh `## ［Unreleased］` changelog sections, commits `Add ［Unreleased］ section for next cycle`, then pushes `main` and the tag. Do not rerun the release script after a tag was pushed.`，提示行 46

  ```text
  The release script pins the newest published model catalog for Nix (`nix/model-catalog.json`) and builds the checkout with it as the Nix build does (it fails if that catalog predates main's model changes; publish one first), bumps all package versions, updates changelogs, regenerates release artifacts, runs `npm run check`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, adds fresh `## [Unreleased]` changelog sections, commits `Add [Unreleased] section for next cycle`, then pushes `main` and the tag. Do not rerun the release script after a tag was pushed.
  ```

- [`.pi/skills/release.md`](https://github.com/earendil-works/pi/blob/v1.10.0/.pi/skills/release.md) — text: `Verify both Node and Bun startup, model/account listing, interactive startup, and at least one real prompt with the intended default provider. The bare commands `/tmp/pi-local-release/node/pi` and `/tmp/pi-local-release/bun/pi` start interactive mode; run each in tmux, submit a prompt, and wait for the model reply before considering the interactive smoke test passed. Failures are release blockers unless the user explicitly accepts the risk.`，提示行 33

  ```text
  Verify both Node and Bun startup, model/account listing, interactive startup, and at least one real prompt with the intended default provider. The bare commands `/tmp/pi-local-release/node/pi` and `/tmp/pi-local-release/bun/pi` start interactive mode; run each in tmux, submit a prompt, and wait for the model reply before considering the interactive smoke test passed. Failures are release blockers unless the user explicitly accepts the risk.
  ```

核验：`v1.10.0`

## 03-repo-harness/05-scope-discipline-and-cost-contracts.md

### E111

核心最小；不属于核心的功能做成扩展，膨胀核心的 PR 会被拒；hook 点也要先讨论

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `First things first: **pi's core is minimal**.`，提示行 7

  ```text
  First things first: **pi's core is minimal**.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.`，提示行 9

  ```text
  If your feature does not belong in the core, it should be an extension. PRs that bloat the core will likely be rejected.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Pi's core exists to be minimal and to be extensible so that it can be influenced and manipulated by extensions.  Even hook points for extensions however should be well considered and discussed to avoid adding unmaintainable bloat and complex interactions.`，提示行 11

  ```text
  Pi's core exists to be minimal and to be extensible so that it can be influenced and manipulated by extensions.  Even hook points for extensions however should be well considered and discussed to avoid adding unmaintainable bloat and complex interactions.
  ```

核验：`v1.10.0`

### E112

入口即成本合同：check-entry-graphs.mjs 为 5 个包共 12 个显式入口声明 maxFiles/forbid/allow 预算（schema `.` 10；ai `./models` 20、`./utils/*` 3 与特例 `./utils/validation` 42；mcp `.` 18；codemode `.` 12、`./portable` 8、`./cloudflare` 9；durable `.` 123、`./tools` 27、`./images/pi-images` 6、`./images/pi-images/cloudflare` 7、`./images/fit` 102），仅计值导入、超预算在提交时失败；未列出的入口不受检查

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `* Entry points are cost contracts.`，提示行 3

  ```text
  * Entry points are cost contracts.  *  * A package's `exports` map is the only place that says which modules are public, and one stray  * `export *` can silently make a narrow entry drag an entire barrel: importing a 1-file pure  * function through a barrel costs ~37 MB of evaluated module graph, and nothing fails until someone  * measures a process. This walks the value-import graph of every declared entry point and enforces a  * budget per entry, so that regression fails at commit time instead.  *  * Only value imports count. `import type` / `export type` are erased before Node sees them.
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `* Budgets are deliberate. Entries with no budget remain unbounded; each listed entry states the`，提示行 33

  ```text
  * Budgets are deliberate. Entries with no budget remain unbounded; each listed entry states the  * graph it is allowed to reach.
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `"packages/schema": {`

  ```text
  "packages/schema": { 		// The format checks (vendored from TypeBox, about 40 KB) load only through ./formats. 		".": { maxFiles: 10, forbid: ["schema/src/formats/"] }, 	},
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `"./utils/validation": { maxFiles: 42,`

  ```text
  "packages/ai": { 		"./models": { 			// Request telemetry reaches pi-ai's telemetry.ts and pi-telemetry's root (index, noop, metrics, memory). 			// Request identity reaches utils/identity.ts and its version constant. 			maxFiles: 20, 			forbid: ["providers/", "models.generated.ts", "index.ts", "utils/validation.ts", "utils/string-enum.ts"], 			allow: ["packages/telemetry/src/index.ts"], 		}, 		"./utils/*": { 			maxFiles: 3, 			forbid: ["providers/", "api/", "index.ts"], 			overrides: { 				// Tool argument validation runs on pi-schema: its validator, coercion and format checks (the checks TypeBox's 				// validator ran by default). TypeBox, an external package, was not counted before. 				"./utils/validation": { maxFiles: 42, forbid: ["providers/", "api/", "packages/ai/src/index.ts"] }, 			}, 		}, 	},
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `"packages/codemode": {`

  ```text
  "packages/mcp": { 		// The config schema's builders load only through ./config-schema: the root imports its types, never its values. 		// The root's 18 files: the client, its transports and protocol, the config validator, and the tool helpers. 		".": { maxFiles: 18, forbid: ["packages/schema/src/", "mcp/src/config-schema.ts"] }, 	}, 	"packages/codemode": { 		// Node and Bun users never load the Cloudflare entry, which imports the `cloudflare:workers` built-in. 		".": { maxFiles: 12, forbid: ["codemode/src/cloudflare.ts"] }, 		// Runtimes without Node built-ins (Workers, browsers) import these; neither may reach the worker-thread host 		// or the file-based wasm loader. 		"./portable": { 			maxFiles: 8, 			forbid: ["codemode/src/index.ts", "runtime/host.ts", "runtime/worker.ts", "codemode/src/wasm.ts"], 		}, 		"./cloudflare": { 			maxFiles: 9, 			forbid: ["codemode/src/index.ts", "runtime/host.ts", "runtime/worker.ts", "codemode/src/wasm.ts"], 		}, 	},
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `maxFiles: 123,`

  ```text
  maxFiles: 123, 			forbid: [ 				"packages/ai/src/index.ts", 				"packages/ai/src/utils/string-enum.ts", 				// The image processors (WebAssembly) load only through `./images` and `./images/pi-images`. 				"packages/durable/src/images/", 			],
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `"./images/fit": {`

  ```text
  "./tools": { maxFiles: 27, forbid: ["packages/durable/src/images/", "packages/schema/src/formats/"] }, 		// pi-images' processor (6 files, 7 for the Workers entry): the shared policy and the header readers, never 		// Photon's processor, whose 1.9 MB wasm a Workers bundle of `/images/pi-images/cloudflare` would otherwise carry. 		"./images/pi-images": { 			maxFiles: 6, 			forbid: ["packages/durable/src/images/index.ts", "packages/durable/src/images/node.ts"], 		}, 		"./images/pi-images/cloudflare": { 			maxFiles: 7, 			forbid: ["packages/durable/src/images/index.ts", "packages/durable/src/images/node.ts"], 		}, 		// The fit-images extension hooks the Harness's tool task, so it reaches most of the root's graph (what a Harness 		// user loads anyway); the processors stay behind `./images` and `./images/pi-images`. The tool task resolves a 		// pending namespace's tools (harness/namespaces.ts) by pi-codemode's name matching (`/names`, one file). 		"./images/fit": { 			maxFiles: 102, 			forbid: [ 				"packages/durable/src/images/index.ts", 				"packages/durable/src/images/node.ts", 				"packages/durable/src/images/pi-images/", 			], 		},
  ```

核验：`v1.10.0`

### E113

自动关闭制造审阅缓冲，让维护者按自己的节奏重开达标 issue

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `pi receives more issues than the maintainers can responsibly review in real time. Many reports do not meet the quality bar in this guide or do not follow CONTRIBUTING.md. Some are slung at the repository mindlessly via an agent instead of being reviewed and shaped by the person submitting them. Auto-closing creates a buffer so maintainers can review the tracker on their own schedule and reopen the issues that meet the quality bar.`，提示行 81

  ```text
  pi receives more issues than the maintainers can responsibly review in real time. Many reports do not meet the quality bar in this guide or do not follow CONTRIBUTING.md. Some are slung at the repository mindlessly via an agent instead of being reviewed and shaped by the person submitting them. Auto-closing creates a buffer so maintainers can review the tracker on their own schedule and reopen the issues that meet the quality bar.
  ```

核验：`v1.10.0`

### E114

第三方 package 以完全权限运行，安装前须审源码；宿主提供包须 peerDependencies 且不打包

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Project packages are installed and loaded only after project trust is resolved. Packages can execute extension code and can include skills that instruct the model to run programs. Review third-party package source before installing it. Review project package declarations before granting project trust.`，提示行 21

  ```text
  Project packages are installed and loaded only after project trust is resolved. Packages can execute extension code and can include skills that instruct the model to run programs. Review third-party package source before installing it. Review project package declarations before granting project trust.
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.`，提示行 88

  ```text
  Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Do not list host-provided packages in `dependencies`. A physical copy can bypass Pi's extension module mapping in compiled ESM and create duplicate classes, registries, and initialization work. Pi reports an extension warning when it detects this manifest configuration. Other Pi packages used as dependencies must be included in the published tarball and referenced through their `node_modules` resource paths.`，提示行 90

  ```text
  Do not list host-provided packages in `dependencies`. A physical copy can bypass Pi's extension module mapping in compiled ESM and create duplicate classes, registries, and initialization work. Pi reports an extension warning when it detects this manifest configuration. Other Pi packages used as dependencies must be included in the published tarball and referenced through their `node_modules` resource paths.
  ```

核验：`v1.10.0`

## 02-extension-development/02-terms-and-mental-models.md

### E115

运行时三层：agent core / coding-agent / 扩展运行时；/reload 触发重载（重新加载 keybindings、extensions、skills、templates、themes 与 context 文件）；会话持有模型、工具、队列、压缩与扩展运行时

- [`packages/coding-agent/docs/slash-commands.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/slash-commands.md) — text: `| `/reload` | Reload keybindings, extensions, skills, templates, themes, and context files |`，提示行 49

  ```text
  | `/reload` | Reload keybindings, extensions, skills, templates, themes, and context files |
  ```

- [`packages/coding-agent/docs/sdk.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sdk.md) — text: `## Session lifecycle`，提示行 26

  ```text
  ## Session lifecycle
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `Pi coordinates model requests, tool execution, context assembly, and session storage. A session is Pi's record of a conversation, including messages, tool calls and results, model changes, compactions, and other events.`，提示行 3

  ```text
  Pi coordinates model requests, tool execution, context assembly, and session storage. A session is Pi's record of a conversation, including messages, tool calls and results, model changes, compactions, and other events.
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `## Interfaces`，提示行 33

  ```text
  ## Interfaces
  ```

核验：`v1.10.0`

### E116

skill 可以是单文件 Markdown，也可以是含 SKILL.md 的目录；启动只注入 name/description/path

- [`packages/coding-agent/docs/skills.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/skills.md) — text: `Pi accepts some standalone Markdown skills, but a directory containing `SKILL.md` is the portable form and should be preferred. See ［Settings］(settings.md#resources) and ［Pi Packages］(packages.md) for additional locations.`，提示行 63

  ```text
  Pi accepts some standalone Markdown skills, but a directory containing `SKILL.md` is the portable form and should be preferred. See [Settings](settings.md#resources) and [Pi Packages](packages.md) for additional locations.
  ```

核验：`v1.10.0`

### E117

生命周期：before_agent_start → 事件 → agent_end；agent_before_settle 是最后可行动边界，agent_settled 仅通知

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — heading: `Lifecycle Overview`，提示行 54

  ```text
  ### Lifecycle Overview
  ```

核验：`v1.10.0`

### E118

session_before_compact：扩展可提供自定义摘要（fromHook）并把 usage 计入会话统计

- [`packages/coding-agent/docs/compaction.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/compaction.md) — text: `### session_before_compact`，提示行 297

  ```text
  ### session_before_compact
  ```

核验：`v1.10.0`

### E119

SessionManager 拥有条目树与叶子；分支敏感状态从 getBranch() 重建，不重放文件

- [`packages/coding-agent/docs/sdk.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sdk.md) — text: `## Session lifecycle`，提示行 26

  ```text
  ## Session lifecycle
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — heading: `ctx.sessionManager`，提示行 348

  ```text
  Read-only access to session state: `getCwd()`, `getSessionDir()`, `getSessionId()`, `getSessionFile()`, `getSessionName()`, `getHeader()`, `getEntries()`, `getEntry()`, `getBranch()`, `getTree()`, `getLeafId()`, `getLeafEntry()`, `getLabel()`, `buildContextEntries()`, and `buildSessionProjection()`. See [Session Format](session-format.md) for entry types.
  ```

核验：`v1.10.0`

### E120

接续命令：--continue/--resume、/resume /new、/tree /fork /clone、/import、/export /share

- [`packages/coding-agent/docs/sessions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/sessions.md) — text: `Pi saves a conversation as a session. The active branch of that session supplies conversation history for the next model request. Use session commands to continue work, explore another branch, or reduce the amount of history sent to the model.`，提示行 3

  ```text
  Pi saves a conversation as a session. The active branch of that session supplies conversation history for the next model request. Use session commands to continue work, explore another branch, or reduce the amount of history sent to the model.
  ```

- [`packages/coding-agent/docs/slash-commands.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/slash-commands.md) — text: `| `/export ［path］` | Export the session as HTML or JSONL |`，提示行 38

  ```text
  | `/export [path]` | Export the session as HTML or JSONL |
  ```

核验：`v1.10.0`

### E121

RPC 模式下部分 UI 方法降级：custom() 等需终端直连的方法不可用

- [`packages/coding-agent/docs/rpc-extension-ui.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/rpc-extension-ui.md) — text: `Some `ExtensionUIContext` methods are not supported or degraded in RPC mode because they require direct terminal UI access:`，提示行 14

  ```text
  Some `ExtensionUIContext` methods are not supported or degraded in RPC mode because they require direct terminal UI access:
  ```

核验：`v1.10.0`

## 03-repo-harness/00-index.md

### E122

agent 从仓库根运行并遵守 AGENTS；CONTRIBUTING 对 AI 生成代码要求理解

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `If you use an agent, run it from the `pi` root directory so it picks up `AGENTS.md` automatically. Your agent must follow the rules and guidelines in that file.`，提示行 19

  ```text
  If you use an agent, run it from the `pi` root directory so it picks up `AGENTS.md` automatically. Your agent must follow the rules and guidelines in that file.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `Multiple pi sessions may be running in this cwd at the same time, each modifying different files. Git operations that touch unstaged, staged, or untracked files outside your own changes will stomp on other sessions' work. Follow these rules:`，提示行 54

  ```text
  Multiple pi sessions may be running in this cwd at the same time, each modifying different files. Git operations that touch unstaged, staged, or untracked files outside your own changes will stomp on other sessions' work. Follow these rules:
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `**You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.`，提示行 15

  ```text
  **You must understand your code.** If you cannot explain what your changes do and how they interact with the rest of the system, your PR will be closed.
  ```

核验：`v1.10.0`

## 04-sdlc-reference/00-index.md

### E123

主仓权威位置表：批准文件（.github/APPROVED_CONTRIBUTORS）、install-lock、nix pin（nix/model-catalog.json）、changelog（packages/*/CHANGELOG.md）、MCP baseline（baseline.json）与 R2 latest 指针（releases/v1/latest.json）

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `const APPROVED_FILE = '.github/APPROVED_CONTRIBUTORS';`

  ```text
  const APPROVED_FILE = '.github/APPROVED_CONTRIBUTORS';
  ```

- [`.github/workflows/approve-contributor.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/approve-contributor.yml) — text: `git add .github/APPROVED_CONTRIBUTORS`

  ```text
  git config user.name "github-actions[bot]"           git config user.email "github-actions[bot]@users.noreply.github.com"           git add .github/APPROVED_CONTRIBUTORS           git diff --staged --quiet || git commit -m "chore: approve contributors from issue #${{ github.event.issue.number }}"
  ```

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `"check:install-lock:coding-agent": "node scripts/generate-coding-agent-install-lock.mjs --check",`

  ```text
  "check:install-lock:coding-agent": "node scripts/generate-coding-agent-install-lock.mjs --check",
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `# The flake builds with the model catalog revision pinned in`，提示行 3

  ```text
  # The flake builds with the model catalog revision pinned in # nix/model-catalog.json.
  ```

- [`.github/workflows/nix.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/nix.yml) — text: `# A release tag must build with its committed pin; it cannot be changed.`

  ```text
  # A release tag must build with its committed pin; it cannot be changed.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Changelog`

  ```text
  Location: `packages/*/CHANGELOG.md` (one per package).  Sections under `## [Unreleased]`: `### Breaking Changes` (API changes requiring migration), `### Added`, `### Changed`, `### Fixed`, `### Removed`.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.`，提示行 69

  ```text
  Do not edit `CHANGELOG.md`. Changelog entries are added by maintainers.
  ```

- [`.github/workflows/ci.yml`](https://github.com/earendil-works/pi/blob/v1.10.0/.github/workflows/ci.yml) — text: `packages/coding-agent/test/mcp-conformance/baseline.json`

  ```text
  # Runs pi's MCP client from source against the pinned official conformance suite and fails on       # regressions against packages/coding-agent/test/mcp-conformance/baseline.json.       - name: MCP client conformance         run: npm run test:mcp-conformance
  ```

- [`scripts/publish-release-announcement.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/publish-release-announcement.mjs) — text: `const RELEASES_PREFIX = "releases/v1";`

  ```text
  const RELEASES_PREFIX = "releases/v1"; const INSTALLER_PREFIX = "installer/v1";
  ```

核验：`v1.10.0`

## 04-sdlc-reference/08-applicability-boundary.md

### E124

宿主向扩展提供的五个包（@earendil-works/pi-ai、@earendil-works/pi-agent-core、@earendil-works/pi-coding-agent、@earendil-works/pi-tui、typebox）须放 peerDependencies 用 "*" 且不打包，不得放 dependencies

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Pi supplies these packages to extensions and skills:`

  ```text
  Pi supplies these packages to extensions and skills:  - `@earendil-works/pi-ai` - `@earendil-works/pi-agent-core` - `@earendil-works/pi-coding-agent` - `@earendil-works/pi-tui` - `typebox`
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.`，提示行 88

  ```text
  Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Do not list host-provided packages in `dependencies`.`

  ```text
  Do not list host-provided packages in `dependencies`. A physical copy can bypass Pi's extension module mapping in compiled ESM and create duplicate classes, registries, and initialization work. Pi reports an extension warning when it detects this manifest configuration.
  ```

核验：`v1.10.0`

## 02-extension-development/00-index.md

### E125

资源判别（扩展/skill/template）、压缩钩子、host 包合同、RPC UI 降级

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `Extensions are TypeScript modules that extend Pi's behavior. They can subscribe to lifecycle events, register custom tools callable by the LLM, add commands, and more.`，提示行 3

  ```text
  Extensions are TypeScript modules that extend Pi's behavior. They can subscribe to lifecycle events, register custom tools callable by the LLM, add commands, and more.
  ```

- [`packages/coding-agent/docs/compaction.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/compaction.md) — text: `### session_before_compact`，提示行 297

  ```text
  ### session_before_compact
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.`，提示行 88

  ```text
  Declare the host-provided packages listed above in `peerDependencies` with a `"*"` range and do not bundle them. Pi suppresses automatic peer installation for managed npm packages and git packages installed with npm, pnpm, or Bun. Local packages are not installed or modified, so their dependency tree remains the package author's responsibility.
  ```

- [`packages/coding-agent/docs/rpc-extension-ui.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/rpc-extension-ui.md) — text: `Some `ExtensionUIContext` methods are not supported or degraded in RPC mode because they require direct terminal UI access:`，提示行 14

  ```text
  Some `ExtensionUIContext` methods are not supported or degraded in RPC mode because they require direct terminal UI access:
  ```

核验：`v1.10.0`

## 02-extension-development/01-new-extension-repository.md

### E126

jiti 加载、agent dir 与 project trust、工具合同、faux 测试、package 分发与干净安装验证

- [`packages/coding-agent/docs/cli.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/cli.md) — text: `- `-ne`, `--no-extensions`<br>`，提示行 196

  ```text
  - `-ne`, `--no-extensions`<br>
  ```

- [`packages/coding-agent/docs/slash-commands.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/slash-commands.md) — text: `| `/trust` | Save a project trust decision for future Pi processes |`，提示行 48

  ```text
  | `/trust` | Save a project trust decision for future Pi processes |
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — heading: `Custom Tools`，提示行 245

  ```text
  ## Custom Tools
  ```

- [`packages/coding-agent/docs/packages.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/packages.md) — text: `Pi packages install and distribute extensions, skills, prompt templates, and themes as one unit. Use a package when a customization should be shared through npm or git, or when several resources belong together.`，提示行 3

  ```text
  Pi packages install and distribute extensions, skills, prompt templates, and themes as one unit. Use a package when a customization should be shared through npm or git, or when several resources belong together.
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/01-who-the-rules-are-for.md

### E127

AGENTS.md 面向零上下文与并发 agent 的代码质量与对话规则，以及 CONTRIBUTING.md 的机器垃圾挡板

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `No runtime checks of values whose types TypeScript already guarantees`

  ```text
  No runtime checks of values whose types TypeScript already guarantees (no `typeof`/`instanceof`/`Array.isArray`/shape guards on typed parameters, typed callback results or typed declarations).
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `When the user asks a question, answer it first before making edits or running implementation commands.`

  ```text
  When the user asks a question, answer it first before making edits or running implementation commands.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `No defensive code against broken adapters, callers or our own modules.`

  ```text
  No defensive code against broken adapters, callers or our own modules.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `Multiple pi sessions may be running in this cwd at the same time, each modifying different files.`

  ```text
  Multiple pi sessions may be running in this cwd at the same time, each modifying different files.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Some are slung at the repository mindlessly via an agent instead of being reviewed and shaped by the person submitting them.`

  ```text
  Some are slung at the repository mindlessly via an agent instead of being reviewed and shaped by the person submitting them.
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/02-quality-by-things-that-can-fail.md

### E128

9 步 check 链、入口图预算、model.type grit 规则、erasableSyntaxOnly 与 biome noExplicitAny: off

- [`package.json`](https://github.com/earendil-works/pi/blob/v1.10.0/package.json) — text: `tsc --noEmit -p packages/coding-agent/examples/tsconfig.json`

  ```text
  "check": "node scripts/biome-check.mjs --write && npm run check:pinned-deps && npm run check:runtime-deps && npm run check:ts-imports && npm run check:entry-graphs && npm run check:install-lock:coding-agent && tsc --noEmit && tsc --noEmit -p packages/coding-agent/examples/tsconfig.json && npm run check:browser-smoke"
  ```

- [`scripts/check-entry-graphs.mjs`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/check-entry-graphs.mjs) — text: `Entry points are cost contracts.`

  ```text
   * Entry points are cost contracts.  *  * A package's `exports` map is the only place that says which modules are public, and one stray  * `export *` can silently make a narrow entry drag an entire barrel: importing a 1-file pure  * function through a barrel costs ~37 MB of evaluated module graph, and nothing fails until someone  * measures a process. This walks the value-import graph of every declared entry point and enforces a  * budget per entry, so that regression fails at commit time instead.
  ```

- [`scripts/biome/model-type-comparison.grit`](https://github.com/earendil-works/pi/blob/v1.10.0/scripts/biome/model-type-comparison.grit) — text: `Chat models may omit `type``

  ```text
  Chat models may omit `type`, so a direct comparison with "chat" misses them.
  ```

- [`tsconfig.base.json`](https://github.com/earendil-works/pi/blob/v1.10.0/tsconfig.base.json) — text: `"erasableSyntaxOnly": true`

  ```text
  "erasableSyntaxOnly": true
  ```

- [`biome.json`](https://github.com/earendil-works/pi/blob/v1.10.0/biome.json) — text: `"noExplicitAny": "off"`

  ```text
  "noExplicitAny": "off"
  ```

核验：`v1.10.0`

### E129

p4 的评审回合由两个新开的 agent 读整笔改动（Opus 查契合与简洁，Astra 查正确性与健壮性），只覆盖 base、`/v1*`、things layer、harness、Chord 与 Durable，且在改动先部署到测试 Pi、有人上手之后；testing.md 的十二条里仍有 query plans、mutation check 与「复现变测试」

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `5. **Then the review rounds**, for code in the base, `/v1*`, the things layer, the harness, Chord or Durable: two fresh `，提示行 69

  ```text
  5. **Then the review rounds**, for code in the base, `/v1*`, the things layer, the harness, Chord or Durable: two    fresh agents read the whole change with the area's guide. **Opus**: fit with the design, clean and simple code    (the code rules, no needless parts). **Astra** (the latest GPT Astra on OpenAI Codex where it's available, now    `openai-codex/gpt-6.3-astra`): correctness and robustness (concurrency, failures, cost). Bugs and    design misfits are fixed in follow-up commits; a reviewer's reproduction becomes a test named after its rule.
  ```

- [`apps/p4/docs/testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/testing.md) — text: `12. **The mutation check** over the rules you added or changed in the base, the things layer or the harness (for a plugi`，提示行 141

  ```text
  12. **The mutation check** over the rules you added or changed in the base, the things layer or the harness (for a     plugin, where a rule is subtle), run beside your other work, never holding up a commit:
  ```

- [`apps/p4/docs/testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/testing.md) — text: `6. **Query plans.** Every named query has a plan test ("A kind's tests").`，提示行 132

  ```text
  6. **Query plans.** Every named query has a plan test ("A kind's tests").
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/04-rewrite-is-cheap.md

### E130

垂直切片代替自底向上；p4 的决策边界是「谁决定什么」的表格，加向 Mario 提问的固定格式（问题、代码、改动、影响、推荐），依赖它的工作等待

- [`packages/chord/docs/slices.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/chord/docs/slices.md) — text: `Building bottom-up made each layer guess the needs of callers that did not exist yet; L2 grew generic machinery (nodes, `，提示行 8

  ```text
  Building bottom-up made each layer guess the needs of callers that did not exist yet; L2 grew generic machinery (nodes, sinks, deliveries, publications) that nobody could follow, and was deleted.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `A question for Mario is short and has code: the problem in a sentence or two, code that shows it, the change as code, wh`，提示行 21

  ```text
  A question for Mario is short and has code: the problem in a sentence or two, code that shows it, the change as code, whom it hits and what it costs, a recommendation. Work that depends on the answer waits.
  ```

核验：`v1.10.0`

## 03-repo-harness/01-agent-entry-rules.md

### E131

AGENTS.md 的 Conversational Style、Code Quality、Chord v2 Code Style、Reviews 与 apps 分区规则

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Conversational Style`

  ```text
  ## Conversational Style
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Code Quality`

  ```text
  ## Code Quality
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Chord v2 Code Style`

  ```text
  ## Chord v2 Code Style
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Reviews`

  ```text
  ## Reviews
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — heading: `Working on p4`

  ```text
  ## Working on p4
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/03-where-investment-moves.md

### E132

p4 的设计写进它改动的文档（同一提交），指南错了或沉默在同一次提交修；Chord 要求实现者与评审者通读规格与 design.md。动工前不再要求把计划写成 issue 评论

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `never a change's design: what a change decides goes into the docs it touches, in the same commit.`，提示行 6

  ```text
  never a change's design: what a change decides goes into the docs it touches, in the same commit.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `**Docs change with the code**, in the same commit. A doc found wrong or silent is fixed in the commit that shows it.`，提示行 39

  ```text
  **Docs change with the code**, in the same commit. A doc found wrong or silent is fixed in the commit that shows it.
  ```

- [`packages/chord/docs/slices.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/chord/docs/slices.md) — text: `Implementers and reviewers read the slice spec, the feature map below and the whole of `design.md` in full, and check th`，提示行 22

  ```text
  Implementers and reviewers read the slice spec, the feature map below and the whole of `design.md` in full, and check the work against all three; a slice spec's section citations are for orientation, not a reading limit
  ```

核验：`v1.10.0`

### E133

人的控制点：谁决定什么（Mario 对 API、命名、Chord、Durable）、改动先部署到测试 Pi 并由提出者上手（桌面与手机）、之后才是评审回合

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `## Who decides | What | Who | | --- | --- | | your plugin | you | | another plugin | agree with whoever works on it | | `，提示行 11

  ```text
  ## Who decides  | What | Who | | --- | --- | | your plugin | you | | another plugin | agree with whoever works on it | | the base (`src/`, the things layer `src/things` among it), the harness | anyone, with a ping to Mario (what changes and why, before pushing); the change is reviewed (below) | | the API as [target-api.md](target-api.md) states it (`/v1*`), names and words ([names.md](names.md)) | Mario | | Chord (`packages/chord`) and Durable (`packages/durable`) | Mario's yes before anything is built, also for a bug fix |  A question for Mario is short and has code: the problem in a sentence or two, code that shows it, the change as code, whom it hits and what it costs, a recommendation. Work that depends on the answer waits. A decision that changes the target goes into `target-api.md` when it is taken, the part not built yet marked "(planned)" with its Linear issue; the code that builds it removes the mark.  A reviewer's edge case is not a requirement: ask whether it is in scope before building for it.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `3. **Look at it running:** the person who asked tries it there, desktop and phone (Safari on iOS, Chrome or Firefox on A`，提示行 66

  ```text
  3. **Look at it running:** the person who asked tries it there, desktop and phone (Safari on iOS, Chrome or Firefox    on Android), and asks for changes.
  ```

核验：`v1.10.0`

### E134

准入是审阅缓冲：auto-close 与静默关闭把维护者时间当稀缺资源

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `A reply is maintenance work too.`

  ```text
  A reply is maintenance work too. Low-signal issues, unclear reports, duplicates, and issues that do not follow this guide may be closed without discussion. This keeps time available for reproducible bugs, thoughtful requests, and contributors who have done the work to make their report actionable.
  ```

- [`CONTRIBUTING.md`](https://github.com/earendil-works/pi/blob/v1.10.0/CONTRIBUTING.md) — text: `Auto-closing creates a buffer so maintainers can review the tracker on their own schedule`

  ```text
  Auto-closing creates a buffer so maintainers can review the tracker on their own schedule and reopen the issues that meet the quality bar.
  ```

核验：`v1.10.0`

### E135

决策被编号记录，且一物一名：things-decisions.md 实际已记至第 260 条决策（文件头注仍写 items 1 to 247），names.md 规定新词由 Mario 决定

- [`apps/p4/docs/things-decisions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/things-decisions.md) — text: `The decisions behind the target API (［`target-api.md`］(target-api.md)), items 1 to 247, newest last, with who decided an`，提示行 3

  ```text
  The decisions behind the target API ([`target-api.md`](target-api.md)), items 1 to 247, newest last, with who decided and why.
  ```

- [`apps/p4/docs/things-decisions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/things-decisions.md) — text: `260. DECIDED (Mario's issue, ［ERNDL-1664 Groups: rename, delete and invite from the group's`，提示行 3228

  ```text
  260. DECIDED (Mario's issue, [ERNDL-1664 Groups: rename, delete and invite from the group's
  ```

- [`apps/p4/docs/names.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/names.md) — text: `One name per thing, the same in plugins, contracts, code and docs. A plugin is named after the one thing it owns, and ev`，提示行 3

  ```text
  One name per thing, the same in plugins, contracts, code and docs. A plugin is named after the one thing it owns, and everything it owns carries that name. Chord's terms (host, link, facet, contract, object, reference, registry, table, query, list) mean what `packages/chord/docs/design.md` §2 says. A new word is Mario's decision.
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/04-rewrite-is-cheap.md

### E136

AGENTS.md：不保兼容、删除前先问、不得为修旧类型删功能

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `Do not preserve backward compatibility unless the user asks for it.`

  ```text
  Do not preserve backward compatibility unless the user asks for it.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `Always ask before removing functionality or code that appears intentional.`

  ```text
  Always ask before removing functionality or code that appears intentional.
  ```

- [`AGENTS.md`](https://github.com/earendil-works/pi/blob/v1.10.0/AGENTS.md) — text: `Never remove or downgrade code to fix type errors from outdated deps; upgrade the dep instead.`

  ```text
  Never remove or downgrade code to fix type errors from outdated deps; upgrade the dep instead.
  ```

核验：`v1.10.0`

### E137

p4 的数据兼容边界：存储数据变更要升版本并带迁移与测试；p2 只作灵感；不手搓 Chord 已有的原语

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `p2 (`apps/p2/plugins/`) shows what people use and what hurts; p2 is inspiration only, no code or layout carried over.`，提示行 31

  ```text
  p2 (`apps/p2/plugins/`) shows what people use and what hurts; p2 is inspiration only, no code or layout carried   over.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `**Stored data changes bump the version**, with a migration and a test that opens the old store (［data.md］(data.md)). You`，提示行 37

  ```text
  **Stored data changes bump the version**, with a migration and a test that opens the old store   ([data.md](data.md)). Your own Pi's data is the old store your next start opens.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `Chord's primitives (lists, follows, queries, registries, admission), never a hand-made one. - UI: desktop and phone, Bac`，提示行 34

  ```text
  Chord's primitives (lists, follows, queries, registries, admission), never a   hand-made one. - UI: desktop and phone, Back right everywhere ([page.md](page.md)). - **Stored data changes bump the version**, with a migration and a test that opens the old store   ([data.md](data.md)). Your own Pi's data is the old store your next start opens. - **Docs change with the code**, in the same commit. A doc found wrong or silent is fixed in the commit that shows it.   Docs cite a file and a name (a function, a type, a test's title), never line numbers: lines move with every commit.   Comments and docs say why, never history (issue keys, review rounds).
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/05-concurrency-and-decision-rights.md

### E139

p4 的 git 纪律：小步直推 main、显式路径提交、根 AGENTS.md 的 git 禁令照旧、不用 closing words；只有不能分步落地的工作才用独立 worktree

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `Commit small: one change a commit, by explicit paths, message `feat(p4): …`, `fix(p4): …`, `docs(p4): …`; a Linear key a`，提示行 78

  ```text
  Commit small: one change a commit, by explicit paths, message `feat(p4): …`, `fix(p4): …`, `docs(p4): …`; a Linear   key at the end of the first line when the change belongs to a backlog issue (`… (ERNDL-1061)`), never Linear's   closing words (`fixes`, `closes`) next to it.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `The root `AGENTS.md` "Git" rules hold: never `git add -A`, `git add .`, `git stash`, `reset --hard`, `checkout .`, `clea`，提示行 88

  ```text
  The root `AGENTS.md` "Git" rules hold: never `git add -A`, `git add .`, `git stash`, `reset --hard`, `checkout .`,   `clean -fd`, `--no-verify` or a force push; several sessions may work in one checkout. A conflict in a file you did   not change: stop and ask.
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `Branches only for work that can't land in steps (a change across Chord and p4 waiting for Mario's yes): its own worktree`，提示行 91

  ```text
  Branches only for work that can't land in steps (a change across Chord and p4 waiting for Mario's yes): its own   worktree (`git worktree add ../pi-<topic> origin/main`), rebased often, removed once it landed.
  ```

核验：`v1.10.0`

### E140

base 与 harness 谁都能改，但要先 ping Mario 并接受评审；Chord 与 Durable 任何改动（连 bug fix）都要 Mario 先同意

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `| the base (`src/`, the things layer `src/things` among it), the harness | anyone, with a ping to Mario (what changes an`，提示行 17

  ```text
  | the base (`src/`, the things layer `src/things` among it), the harness | anyone, with a ping to Mario (what changes and why, before pushing); the change is reviewed (below) |
  ```

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `| Chord (`packages/chord`) and Durable (`packages/durable`) | Mario's yes before anything is built, also for a bug fix |`，提示行 19

  ```text
  | Chord (`packages/chord`) and Durable (`packages/durable`) | Mario's yes before anything is built, also for a bug fix |
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/08-runtime-design-principles.md

### E141

agent loop 是一次 run 的状态机：消息进入 active branch，组装 system prompt/active branch/tools/model settings，流式回复、执行工具、记录结果，再决定是否进入下一 turn；steering 与 follow-up 有明确插入点

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — heading: `Agent loop`

  ```text
  ## Agent loop
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `A submitted message is added to the active branch. Pi builds a model request from the system prompt, active branch, available tools, and model settings`

  ```text
  A submitted message is added to the active branch. Pi builds a model request from the system prompt, active branch, available tools, and model settings, then sends it through the selected provider.
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `The provider streams an assistant response, which can contain text and tool calls.`

  ```text
  The provider streams an assistant response, which can contain text and tool calls. Pi records the response, executes each tool call, and records the results. That completes one turn.
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `Steering messages enter after the current assistant turn.`

  ```text
  Steering messages enter after the current assistant turn. Follow-up messages enter after the agent has finished its pending work. Aborting stops the current run and returns queued messages to the editor.
  ```

核验：`v1.10.0`

### E142

上下文是有限资源：超阈值或 /compact 触发压缩，按 keepRecentTokens 找切点、摘要旧消息、追加 CompactionEntry、从 firstKeptEntryId 重建上下文；原始条目保留

- [`packages/coding-agent/docs/compaction.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/compaction.md) — heading: `When It Triggers`

  ```text
  ### When It Triggers
  ```

- [`packages/coding-agent/docs/compaction.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/compaction.md) — text: `**Find cut point**`

  ```text
  1. **Find cut point**: Walk backwards through the finalized session projection, accumulating token estimates until `keepRecentTokens` (default 20k, configurable in `~/.pi/agent/settings.json` or `<project-dir>/.pi/settings.json`) is reached
  ```

- [`packages/coding-agent/docs/compaction.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/compaction.md) — text: `Save `CompactionEntry` with summary and `firstKeptEntryId``

  ```text
  4. **Append entry**: Save `CompactionEntry` with summary and `firstKeptEntryId`
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `Compaction inserts a summary entry that replaces older messages in subsequent model requests.`

  ```text
  Compaction inserts a summary entry that replaces older messages in subsequent model requests. The original entries remain in the session tree.
  ```

核验：`v1.10.0`

### E143

工具是合同：嵌套调用并计 usage、isError 带数据失败、parallel 默认/sequential 声明、文件变更走 withFileMutationQueue；工具不能注销，只能以 hidden 收回；terminate 需同批已完成工具同意

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — heading: `Custom Tools`

  ```text
  ## Custom Tools
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `**Usage accounting:** If a tool makes nested LLM calls, return their combined `Usage` as `usage`.`

  ```text
  **Usage accounting:** If a tool makes nested LLM calls, return their combined `Usage` as `usage`. Pi persists it on the tool result and includes it in footer, `/session`, and RPC session totals. `tool_result` handlers can inspect or replace this value.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `**Signaling errors:** To mark a tool execution as failed, throw an error from `execute`, or return a result with `isError: true`.`

  ```text
  **Signaling errors:** To mark a tool execution as failed, throw an error from `execute`, or return a result with `isError: true`. Both report an error result to the LLM; a returned result also keeps `details` and `structuredContent` for rendering and scripts. Other returned values never set the error flag.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `**Execution mode:** Tool calls from one assistant message run in parallel by default.`

  ```text
  **Execution mode:** Tool calls from one assistant message run in parallel by default. Set `executionMode: "sequential"` when a tool must not run concurrently with other calls, for example because it shares mutable in-memory state.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `If your custom tool mutates files, use `withFileMutationQueue()``

  ```text
  If your custom tool mutates files, use `withFileMutationQueue()` so it participates in the same per-file queue as built-in `edit` and `write`. This matters because tool calls run in parallel by default. Without the queue, two tools can read the same old file contents, compute different updates, and then whichever write lands last overwrites the other.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: ``hidden`: registered but unreachable. Re-register a tool with `exposure: "hidden"` to withdraw it, since tools cannot be unregistered.`

  ```text
  `hidden`: registered but unreachable. Re-register a tool with `exposure: "hidden"` to withdraw it, since tools cannot be unregistered.
  ```

- [`packages/coding-agent/docs/extensions.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/extensions.md) — text: `stop after this tool batch when every finalized tool result`

  ```text
  // Optional: stop after this tool batch when every finalized tool result       // in the batch also returns terminate: true.
  ```

核验：`v1.10.0`

### E144

provider/model 是可替换层：统一 LLM API、auth 解析、token/成本追踪、跨 provider handoff 保留上下文

- [`packages/ai/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/README.md) — text: `Unified LLM API with provider collections, automatic auth resolution, token and cost tracking`

  ```text
  Unified LLM API with provider collections, automatic auth resolution, token and cost tracking, and simple context persistence and hand-off to other models mid-session.
  ```

- [`packages/ai/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/README.md) — heading: `Cross-Provider Handoffs`

  ```text
  ## Cross-Provider Handoffs
  ```

- [`packages/ai/README.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/README.md) — text: `The library supports seamless handoffs between different LLM providers within the same conversation.`

  ```text
  The library supports seamless handoffs between different LLM providers within the same conversation. This allows you to switch models mid-conversation while preserving context, including text, tool calls, and tool results.
  ```

核验：`v1.10.0`

### E145

TUI 是渲染问题：component 渲染按宽度的行数组，行只读、按可见列宽测量，状态变化时 invalidate + requestRender

- [`packages/coding-agent/docs/tui.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/tui.md) — text: `A component renders an array of terminal lines for an available width.`

  ```text
  A component renders an array of terminal lines for an available width. It can optionally handle keyboard and mouse input, and it must invalidate cached output when its state or theme-dependent content changes.
  ```

- [`packages/coding-agent/docs/tui.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/tui.md) — text: `Treat lines returned by `render()` as read-only`

  ```text
  Treat lines returned by `render()` as read-only, including `super.render()` in a subclass. Built-in components such as `Container`, `Box`, `Text`, and `Markdown` return the same cached array while nothing changed, so modifying it in place corrupts later frames.
  ```

- [`packages/coding-agent/docs/tui.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/tui.md) — text: `Every rendered line must fit within the supplied width.`

  ```text
  Every rendered line must fit within the supplied width. Measure visible terminal columns rather than string length because ANSI escapes, wide characters, emoji, and combining characters change display width.
  ```

核验：`v1.10.0`

### E146

一个 agent core，多界面：interactive/print/JSON/RPC/SDK 共用同一套 agent 与会话机制

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — heading: `Interfaces`

  ```text
  ## Interfaces
  ```

- [`packages/coding-agent/docs/how-pi-works.md`](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/docs/how-pi-works.md) — text: `All interfaces use the same agent and session mechanisms.`

  ```text
  All interfaces use the same agent and session mechanisms.
  ```

核验：`v1.10.0`

## 01-agent-era-engineering/02-quality-by-things-that-can-fail.md

### E138

p4 评审发现的问题在后续提交里修，评审者的复现变成以规则命名的测试

- [`apps/p4/docs/process.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/process.md) — text: `Bugs and design misfits are fixed in follow-up commits; a reviewer's reproduction becomes a test named after its rule.`，提示行 72

  ```text
  Bugs and    design misfits are fixed in follow-up commits; a reviewer's reproduction becomes a test named after its rule.
  ```

- [`apps/p4/docs/testing.md`](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/testing.md) — text: `11. **A reviewer's reproduction becomes a test.** 12. **The mutation check** over the rules you added or changed in the `，提示行 140

  ```text
  11. **A reviewer's reproduction becomes a test.** 12. **The mutation check** over the rules you added or changed in the base, the things layer or the harness (for a     plugin, where a rule is subtle), run beside your other work, never holding up a commit:     - Add a `Mutation` (`{ rule, file, find, replace, tests, fails, types? }`) to your plugin's `test/mutations.ts`       (model: `test/things/mutations.ts`) on the shared runner `test/mutate.ts`. Each `--rule=<rule>` runs in       its own copy of p4, so several run side by side.     - The runner applies it in the copy (`find` exactly once) and runs `tests` (type-checks them for `types: true`);       one must fail and print `fails`, the rule's own assertion message (`"the workspace's Settings shows its       General"`); a failure elsewhere counts as `ELSEWHERE`, not caught. A `fails` text the passing run prints is refused.     - Each case times out at two minutes, as in `npm test`: a mutant that hangs a wait prints its failure.
  ```

核验：`v1.10.0`

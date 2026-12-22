#!/usr/bin/env node
/**
 * Negative and positive tests for verify.mjs.
 *
 * Copies the corpus to a fresh temporary directory, then checks:
 * - the untouched copy passes;
 * - an out-of-baseline external link is rejected;
 * - a missing anchor in a relative link is rejected;
 * - a missing trailing newline is rejected;
 * - a directory without README.md is rejected.
 *
 * Runs against the copy only; the corpus itself is never modified.
 * Prints the temporary directory location at exit.
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { verifyCorpus, BASELINE_TAG } from "./verify.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "pi-corpus-verify-test-"));
const corpus = join(work, "corpus");
cpSync(here, corpus, { recursive: true });

function mutate(name, fn) {
	const dir = join(work, name);
	cpSync(corpus, dir, { recursive: true });
	fn(dir);
	return dir;
}

// 1. Untouched copy passes.
{
	const { ok, errors } = verifyCorpus(corpus);
	assert.ok(ok, `untouched copy should pass, got: ${errors.join("; ")}`);
}

// 2. External link outside the pinned baseline is rejected.
{
	const dir = mutate("out-of-baseline", (d) => {
		const file = join(d, "README.md");
		writeFileSync(file, `link to [nowhere](https://example.com/other)\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes(`pinned ${BASELINE_TAG}`)), `expected pinned-link rejection, got: ${errors.join("; ")}`);
}

// 3. Missing anchor in a relative link is rejected.
{
	const dir = mutate("missing-anchor", (d) => {
		const file = join(d, "README.md");
		writeFileSync(file, `bad anchor to [terms](./02-extension-development/02-terms-and-mental-models.md#no-such-heading)\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("anchor #no-such-heading not found")), `expected anchor rejection, got: ${errors.join("; ")}`);
}

// 4. Missing trailing newline is rejected.
{
	const dir = mutate("no-newline", (d) => {
		const file = join(d, "README.md");
		writeFileSync(file, "no trailing newline");
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("missing trailing newline")), `expected newline rejection, got: ${errors.join("; ")}`);
}

// 5. Directory without README.md is rejected.
{
	const dir = mutate("no-readme", (d) => {
		rmSync(join(d, "_coverage", "README.md"));
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("_coverage: directory has no README.md")), `expected README rejection, got: ${errors.join("; ")}`);
}

// 6. SVG missing accessibility metadata is rejected.
{
	const dir = mutate("bad-svg", (d) => {
		const file = join(d, "02-extension-development", "figures", "completion-ladder.svg");
		writeFileSync(file, readFileSync(file, "utf8").replace('role="img"', ""));
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes('missing role="img"')), `expected SVG metadata rejection, got: ${errors.join("; ")}`);
}

// 7. Unreferenced figure is rejected.
{
	const dir = mutate("orphan-figure", (d) => {
		writeFileSync(join(d, "02-extension-development", "figures", "orphan.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 10 10\" role=\"img\"><title>x</title><desc>x</desc></svg>\n");
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("orphan.svg: figure is not referenced")), `expected orphan-figure rejection, got: ${errors.join("; ")}`);
}

// 8. Empty inline reference is rejected.
{
	const dir = mutate("empty-ref", (d) => {
		const file = join(d, "02-extension-development", "00-index.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n测试：见 ）\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("empty reference after 见")), `expected empty-ref rejection, got: ${errors.join("; ")}`);
}

// 9. Numbered link label that disagrees with the target page is rejected.
{
	const dir = mutate("link-label", (d) => {
		const file = join(d, "03-repo-harness", "01-agent-entry-rules.md");
		writeFileSync(file, readFileSync(file, "utf8").replace("[05](./05-scope-discipline-and-cost-contracts.md)", "[06](./05-scope-discipline-and-cost-contracts.md)"));
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("link label [06] does not match target page 05")), `expected link-label rejection, got: ${errors.join("; ")}`);
}

// 10. Unknown [E###] reference is rejected.
{
	const dir = mutate("unknown-claim", (d) => {
		const file = join(d, "02-extension-development", "00-index.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n[E999](../_evidence/render.md#e999)\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("unknown claim [E999]")), `expected unknown-claim rejection, got: ${errors.join("; ")}`);
}

// 11. A registered claim that its page never cites is rejected.
{
	const dir = mutate("orphan-claim", (d) => {
		const file = join(d, "_evidence", "claims.json");
		const data = JSON.parse(readFileSync(file, "utf8"));
		data.entries.push({
			id: "E999",
			page: "01-agent-era-engineering/03-where-investment-moves.md",
			claim: "test",
			checkedAt: BASELINE_TAG,
			sources: [],
		});
		writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("claim [E999] is registered for this page but not cited")), `expected orphan-claim rejection, got: ${errors.join("; ")}`);
}

// 12. Stale skill count is rejected.
{
	const dir = mutate("skill-count", (d) => {
		const file = join(d, "02-extension-development", "02-terms-and-mental-models.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n测试：四个 skill\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("skill count 四 (4) does not match baseline 5")), `expected skill-count rejection, got: ${errors.join("; ")}`);
}

// 13. Stale prompt count is rejected.
{
	const dir = mutate("prompt-count", (d) => {
		const file = join(d, "03-repo-harness", "02-prompts-as-procedural-contracts.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n测试：八个 prompt\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("prompt count 八 (8) does not match baseline 7")), `expected prompt-count rejection, got: ${errors.join("; ")}`);
}

// 14. Stale check step count is rejected.
{
	const dir = mutate("check-steps", (d) => {
		const file = join(d, "04-sdlc-reference", "03-check-pipeline.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n测试：npm run check 是 10 步检查链\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("check 步数 count 10 (10) does not match baseline 14")), `expected check-step rejection, got: ${errors.join("; ")}`);
}

// 15. Split Markdown table by standalone [E###] is rejected.
{
	const dir = mutate("split-table", (d) => {
		const file = join(d, "04-sdlc-reference", "08-applicability-boundary.md");
		writeFileSync(file, `${readFileSync(file, "utf8")}\n| A | B |\n|---|---|\n| 1 | 2 |\n[E001](../_evidence/render.md#e001)\n| 3 | 4 |\n`);
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("standalone claim splits Markdown table")), `expected split-table rejection, got: ${errors.join("; ")}`);
}

// 16. Stale version stamp inside an SVG is rejected.
{
	const dir = mutate("stale-svg-ver", (d) => {
		const file = join(d, "02-extension-development", "figures", "completion-ladder.svg");
		writeFileSync(file, readFileSync(file, "utf8").replace("</svg>", "<text>来源（tag v1.0.0）</text></svg>"));
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("stale version stamp")), `expected stale-svg-ver rejection, got: ${errors.join("; ")}`);
}

// 17. Figure omitted from figures/README.md is rejected.
{
	const dir = mutate("missing-fig-readme", (d) => {
		const file = join(d, "02-extension-development", "figures", "README.md");
		writeFileSync(file, readFileSync(file, "utf8").replaceAll("completion-ladder.svg", "removed.svg"));
	});
	const { errors } = verifyCorpus(dir);
	assert.ok(errors.some((e) => e.includes("figures/README.md omits completion-ladder.svg")), `expected missing-fig-readme rejection, got: ${errors.join("; ")}`);
}

console.log("All verify.mjs acceptance and rejection tests pass.");
console.log(`Temporary copies retained at: ${work}`);

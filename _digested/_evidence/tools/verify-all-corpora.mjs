#!/usr/bin/env node
/**
 * Unified cross-corpus structural, link, path, SVG, and stale-claim verifier.
 *
 * Covers `_digested`, `_faq_on_digested`, and `_pi_extension_agent_ready_development`:
 * 1. Relative Markdown links, `#heading` anchors, and malformed `[label(path)` links.
 * 2. Active-prose repo paths validated against `git ls-tree <tag>` (skipping
 *    `_change_log/`, `_coverage/`, `_evidence/`, `<!-- archive -->`, `<!-- snapshot -->`,
 *    `## 版本史`, and strikethrough spans).
 * 3. All SVGs: root `<svg>` validity, referenced by at least one `.md`, no stale
 *    pre-baseline tags or deleted-architecture identifiers in live SVGs.
 * 4. Banned fabricated/refuted active-prose claims across all three corpora.
 *
 * usage: node verify-all-corpora.mjs [--repo <dir>] [--corpus <name>] [--tag <tag>]
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
function option(name, fallback) {
	const index = args.indexOf(`--${name}`);
	return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(option("repo", resolve(here, "../../..")));
const corpusFilter = option("corpus", "");
const baselineTag = option("tag", "v1.11.0");
const ALL_CORPORA = ["_digested", "_faq_on_digested", "_pi_extension_agent_ready_development"];
const corpora = corpusFilter ? [corpusFilter] : ALL_CORPORA;

const treeFiles = new Set(
	execFileSync("git", ["-C", repo, "ls-tree", "-r", "--name-only", baselineTag], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	})
		.split("\n")
		.filter(Boolean),
);
const treeDirs = new Set();
for (const file of treeFiles) {
	const parts = file.split("/");
	for (let i = 1; i < parts.length; i++) {
		treeDirs.add(parts.slice(0, i).join("/"));
	}
}

function walk(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === ".git" || entry.name === "node_modules") continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walk(full, out);
		else out.push(full);
	}
	return out;
}

function headingSlug(text) {
	return text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, "")
		.replace(/\s/g, "-");
}

function headingSlugs(md) {
	const slugs = new Set();
	const dup = new Map();
	let fence = false;
	for (const line of md.split("\n")) {
		if (line.trimStart().startsWith("```")) {
			fence = !fence;
			continue;
		}
		if (fence) continue;
		for (const anchor of line.matchAll(/<a\s+id="([^"]+)"/gi)) {
			slugs.add(anchor[1].toLowerCase());
		}
		const m = /^(#{1,6})\s+(.*)$/.exec(line);
		if (!m) continue;
		let slug = headingSlug(m[2].replace(/`/g, ""));
		if (dup.has(slug)) {
			const n = dup.get(slug) + 1;
			dup.set(slug, n);
			slug = `${slug}-${n}`;
		} else {
			dup.set(slug, 0);
		}
		slugs.add(slug);
	}
	return slugs;
}

function stripFences(md) {
	let fence = false;
	return md.split("\n").map((line) => {
		if (line.trimStart().startsWith("```")) {
			fence = !fence;
			return "";
		}
		return fence ? "" : line;
	});
}

function stripStruck(line) {
	return line.replace(/~~[^~]+~~/g, "");
}

const REPO_PATH_RE =
	/(?<![A-Za-z0-9_@.-])((?:packages|apps|scripts|\.github|\.pi|nix)\/[A-Za-z0-9._/@-]+(?:\.[A-Za-z0-9]+)?)/g;

const ACTIVE_BANNED_PROSE = [
	{ name: "React Ink TUI myth", re: /\bReact Ink\b/i },
	{ name: "fabricated PI_DEBUG", re: /\bPI_DEBUG\b/ },
	{ name: "fabricated StaleSessionError", re: /\bStaleSessionError\b/ },
	{ name: "nonexistent pi.registerPrompt", re: /\bpi\.registerPrompt\b/ },
	{ name: "deleted Harness.retryTask", re: /\b(?:Harness\.)?retryTask\b/ },
	{ name: "nonexistent sessionManager.fork/switchSession", re: /\bsessionManager\.(?:fork|switchSession)\s*\(/ },
	{ name: "deleted packages/agent/src/harness/", re: /packages\/agent\/src\/harness\// },
	{ name: "deleted p2-cloud-bundle.yml", re: /\bp2-cloud-bundle\.yml\b/ },
	{ name: "deleted chord-practices.md or kind-pattern.md", re: /\b(?:chord-practices|kind-pattern)\.md\b/ },
	{ name: "deleted packages/chord/docs/spec.md", re: /packages\/chord\/docs\/spec\.md\b/ },
	{ name: "deleted packages/ai/scripts/generate-models.ts", re: /packages\/ai\/scripts\/generate-models\.ts\b/ },
	{ name: "renamed apps/p4* (now apps/roam*)", re: /\bapps\/p4(?:-(?:mac|windows))?(?:\/|\b)/ },
	{ name: "deleted p4-mac.yml", re: /\bp4-mac\.yml\b/ },
	{ name: "deleted scripts/biome/model-type-comparison.grit", re: /\bmodel-type-comparison\.grit\b/ },
];

const LIVE_SVG_BANNED = [
	{ name: "deleted apps/p3", re: /\bapps\/p3\b|\bp3-(?:mac|windows)\b|Working on p3|p2\/p3\/p4/ },
	{ name: "deleted p2-cloud-bundle.yml", re: /p2-cloud-bundle\.yml/ },
	{ name: "deleted chord-practices.md", re: /chord-practices\.md|kind-pattern\.md/ },
	{ name: "obsolete Review <-> Polish / Sign-off", re: /Review\s*[↔<>/-]+\s*Polish|\bSign-off\b|轮转到清零|团队签字/ },
	{ name: "obsolete 无 MCP claim", re: /无\s*MCP\/ACP|✗\s*无桥/ },
	{ name: "deleted agent-harness / session-worker", re: /agent-harness\.ts|session-worker\.ts|faux-session-worker/ },
	{ name: "false PI_CODING_AGENT_DIR in test.sh", re: /PI_CODING_AGENT_DIR/ },
	{ name: "wrong npm-audit inside Tier 1 check", re: /7\.\s*npm-audit\.mjs/ },
	{ name: "inverted typo 成熟度在字数", re: /成熟度在字数，不在边界清晰/ },
	{ name: "obsolete Mistakes 55 rows / 208 decisions", re: /55\s*行.*Mistakes|Mistakes.*55\s*行|208\s*条/ },
	{ name: "renamed apps/p4* (now apps/roam*)", re: /\bapps\/p4(?:-(?:mac|windows))?\b|\bp4-(?:mac|windows)\b|Working on p4/ },
	{ name: "deleted p4-mac.yml", re: /p4-mac\.yml/ },
	{ name: "deleted model-type-comparison.grit", re: /model-type-comparison\.grit/ },
];

const FROZEN_SVG_PREFIXES = ["_faq_on_digested/09_package_ecosystem/svg/"];
const RUNTIME_USER_PI_PATHS =
	/^\.pi\/(?:agent(?:\/|$)|settings\.json$|mcp\.json$|keybindings\.json$|models\.json$|auth\.json$|themes(?:\/|$)|packages(?:\/|$)|p2(?:\/|$)|mobile(?:\/|$)|sessions(?:\/|$)|extensions\/(?:hello|my-|custom-|example|guard|plan|todo|workflow|test))/;

const NON_REPO_SHORTHANDS = new Set([
	"scripts/references/assets",
	".pi/prompts/is/pr/wr/deslop/sa/cl/dup.md",
	".pi/skills/add-llm-provider/github-work/interactive-testing/p2-ui/release.md",
	"packages/env/bin",
]);

const ALLOWED_DEAD_CONTEXT_RE = /删除|移除|作废|已删|已移除|已废|历史|替代|取代|改名|不存在|旧版|而非|并非|不是|非\s*React|formerly|deleted|removed/u;

const failures = [];
let filesChecked = 0;
let svgsChecked = 0;

for (const corpus of corpora) {
	const root = join(repo, corpus);
	if (!existsSync(root)) {
		failures.push(`${corpus}: directory does not exist`);
		continue;
	}
	const files = walk(root);
	const mdFiles = files.filter((f) => f.endsWith(".md"));
	const svgFiles = files.filter((f) => f.endsWith(".svg"));
	const referencedSvgs = new Set();

	for (const file of mdFiles) {
		filesChecked += 1;
		const rel = relative(repo, file);
		const isMeta =
			rel.includes("/_change_log/") ||
			rel.includes("/_coverage/") ||
			rel.includes("/_evidence/") ||
			rel.includes("/starter-kit/");
		const text = readFileSync(file, "utf8");
		const lines = stripFences(text);

		// Whole-file snapshot marker on top 15 lines
		const topBlock = lines.slice(0, 20).join("\n");
		const fileIsSnapshot = topBlock.includes("<!-- snapshot -->") || topBlock.includes("<!-- archive -->");

		let inArchive = false;
		let inSnapshot = false;
		let inVersionHistory = false;

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const trimmed = line.trim();
			if (trimmed === "<!-- archive -->") {
				inArchive = true;
				continue;
			}
			if (trimmed === "<!-- /archive -->") {
				inArchive = false;
				continue;
			}
			if (trimmed === "<!-- snapshot -->") {
				inSnapshot = true;
				continue;
			}
			if (trimmed === "<!-- /snapshot -->") {
				inSnapshot = false;
				continue;
			}
			if (/^##\s+版本史/.test(trimmed)) {
				inVersionHistory = true;
			}

			// 1. Malformed markdown link `[label(path)` missing `]`
			if (/\[[^\]\n]+\((?:\.\.?\/|_digested\/|packages\/|apps\/)[^)\s]+\)/.test(line) && !/\[[^\]\n]+\]\(/.test(line)) {
				failures.push(`${rel}:${i + 1}: malformed markdown link (missing ']') -> ${trimmed.slice(0, 90)}`);
			}

			// 2. Image references
			for (const m of line.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
				const target = m[1];
				if (/^[a-z]+:/i.test(target)) continue;
				const resolved = resolve(dirname(file), target);
				if (resolved.endsWith(".svg")) referencedSvgs.add(resolved);
				if (!existsSync(resolved)) {
					failures.push(`${rel}:${i + 1}: broken image link -> ${target}`);
				}
			}

			// 3. Relative markdown links & heading anchors
			if (!rel.endsWith("/_evidence/PLAN.md")) {
				for (const m of line.matchAll(/(?<!\!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
					const target = m[1];
					if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
					if (target.startsWith("#")) {
						const slugs = headingSlugs(text);
						if (!slugs.has(target.slice(1).toLowerCase())) {
							failures.push(`${rel}:${i + 1}: broken in-page anchor -> ${target}`);
						}
						continue;
					}
					const [pathPart, frag] = target.split("#", 2);
					const resolved = resolve(dirname(file), pathPart);
					if (!existsSync(resolved)) {
						failures.push(`${rel}:${i + 1}: broken relative link -> ${target}`);
					} else if (frag && resolved.endsWith(".md") && statSync(resolved).isFile()) {
						const slugs = headingSlugs(readFileSync(resolved, "utf8"));
						if (!slugs.has(frag.toLowerCase())) {
							failures.push(`${rel}:${i + 1}: broken anchor #${frag} in ${relative(repo, resolved)}`);
						}
					}
				}
			}

			if (isMeta || fileIsSnapshot || inArchive || inSnapshot || inVersionHistory) continue;

			const activeLine = stripStruck(line);

			// 4. Active-prose repo paths must exist at baselineTag (unless explicitly discussed as deleted/history)
			if (!ALLOWED_DEAD_CONTEXT_RE.test(activeLine)) {
				for (const m of activeLine.matchAll(REPO_PATH_RE)) {
					const rawPath = m[1].replace(/[.,;:)`'"]+$/, "");
					const afterMatch = activeLine.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 2);
					if (
						rawPath.includes("*") ||
						rawPath.includes("<") ||
						rawPath.includes("{") ||
						rawPath.includes("@") ||
						rawPath.endsWith("/") ||
						rawPath.endsWith("-") ||
						afterMatch.startsWith("*") ||
						rawPath.includes("...") ||
						RUNTIME_USER_PI_PATHS.test(rawPath) ||
						NON_REPO_SHORTHANDS.has(rawPath)
					) {
						continue;
					}
					if (!treeFiles.has(rawPath) && !treeDirs.has(rawPath)) {
						failures.push(`${rel}:${i + 1}: missing repo path at ${baselineTag}: ${rawPath}`);
					}
				}
			}

			// 5. Banned fabricated/refuted active claims
			for (const rule of ACTIVE_BANNED_PROSE) {
				if (rule.re.test(activeLine) && !ALLOWED_DEAD_CONTEXT_RE.test(activeLine)) {
					failures.push(`${rel}:${i + 1}: banned stale/false claim (${rule.name})`);
				}
			}
		}
	}

	// 6. SVG verification
	for (const svg of svgFiles) {
		svgsChecked += 1;
		const rel = relative(repo, svg);
		if (!referencedSvgs.has(svg)) {
			failures.push(`${rel}: unreferenced orphan SVG`);
		}
		const text = readFileSync(svg, "utf8");
		const trimmed = text.trim();
		if (!trimmed.startsWith("<svg ") || !trimmed.endsWith("</svg>")) {
			failures.push(`${rel}: invalid SVG root element`);
		}
		if (FROZEN_SVG_PREFIXES.some((prefix) => rel.startsWith(prefix))) continue;

		// Check stale baseline tag in SVG source/header notes
		for (const m of text.matchAll(/(?:tag\s+|@\s*|（)(v(?:0\.\d+\.\d+|1\.\d+\.\d+))/g)) {
			const ver = m[1];
			if (ver !== baselineTag && !/（v1\.(?:0|2|4|5|6|8)\.0\s*起/.test(m[0])) {
				failures.push(`${rel}: stale version stamp "${m[0]}" (expected ${baselineTag})`);
			}
		}
		for (const rule of LIVE_SVG_BANNED) {
			if (rule.re.test(text)) {
				failures.push(`${rel}: stale SVG content (${rule.name})`);
			}
		}
	}
}

if (failures.length === 0) {
	console.log(`verify-all-corpora (${baselineTag}): PASS (${filesChecked} md, ${svgsChecked} svg, 0 failures)`);
	process.exit(0);
} else {
	console.error(`verify-all-corpora (${baselineTag}): FAIL (${failures.length} failure(s) across ${filesChecked} md, ${svgsChecked} svg)`);
	for (const f of failures.slice(0, 120)) console.error(`  FAIL ${f}`);
	if (failures.length > 120) console.error(`  ... and ${failures.length - 120} more`);
	process.exit(1);
}

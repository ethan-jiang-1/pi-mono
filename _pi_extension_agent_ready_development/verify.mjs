#!/usr/bin/env node
/**
 * Corpus structure verifier for _pi_extension_agent_ready_development.
 *
 * Enforced rules:
 * - Strict UTF-8 (no BOM, no invalid sequences) for every file.
 * - Exactly one trailing newline.
 * - Markdown links: in-corpus relative targets must exist; fragments must match
 *   a heading slug in the target file; external links may only point to the
 *   pinned Pi baseline tag (BASELINE_TAG).
 * - Markdown image references must point to an existing .svg in a figures dir.
 * - SVG figures: intrinsic size (width/height/viewBox), accessibility metadata
 *   (role="img", <title>, <desc>), root <svg> element.
 * - Every figure is referenced by at least one Markdown page; every directory
 *   in the corpus has a README.md.
 * - Content pages: no empty inline references (e.g. `见 ）`), numbered link
 *   labels match the target page number, `[E###]` references exist and every
 *   registered claim is cited on its page, and repeated fact counts (skills,
 *   prompts, check steps) match the baseline.
 *
 * Not checked: remote content, semantic accuracy, visual layout.
 * Node built-ins only; locates the corpus from this file's own location.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const CORPUS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const BASELINE_TAG = "v1.11.0";
export { BASELINE_TAG };
const PINNED_EXTERNAL = new RegExp(
	`^https://github\\.com/earendil-works/pi/(?:blob|tree)/${BASELINE_TAG.replace(/\./g, "\\.")}(?:/|$)`,
);
const STRICT_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
const CONTENT_DIRS = new Set([
	"01-agent-era-engineering",
	"02-extension-development",
	"03-repo-harness",
	"04-sdlc-reference",
]);
const EMPTY_REF_PATTERNS = [
	{ re: /见\s*）/, message: "empty reference after 见" },
	{ re: /见\s*、/, message: "empty reference after 见、" },
	{ re: /（\s*[，,、；;]\s*）/, message: "empty parenthetical" },
	{ re: /（\s*；/, message: "empty reference before ；" },
	{ re: /[，,]\s*）/, message: "empty clause before ）" },
	{ re: /，，/, message: "doubled comma" },
	{ re: /、\s*）/, message: "empty item before ）" },
	{ re: /、\s*。/, message: "empty item before 。" },
	{ re: /：\s*、/, message: "empty item after ：" },
	{ re: /（\s+）/, message: "empty parentheses" },
	{ re: /在\s{2,}读/, message: "missing source after 在" },
	{ re: /在\s+与\s+/, message: "missing source between 在 and 与" },
	{ re: /(?:由|见|仓库根的|紧随其后的)\s{2,}/, message: "missing inline source token (double space)" },
	{ re: /——\s+（(?!\d+）)/, message: "missing source subject between —— and （" },
];
/**
 * Repeated corpus facts that drift silently across pages. Each entry names the
 * baseline count at the pinned tag; a count of 1 is treated as a generic
 * reference ("一个 skill") rather than a claim about the total.
 */
const COUNT_FACTS = [
	{ label: "skill", expected: 5, re: /([一二三四五六七八九十]|\d+)\s*个\s*skill/gi },
	{
		label: "prompt",
		expected: 7,
		re: /([一二三四五六七八九十]|\d+)\s*个\s*(?:prompt|提示词)/gi,
		skipLine: (line) => line.includes("路由到"),
	},
	{
		label: "check 步数",
		expected: 14,
		re: /([一二三四五六七八九十]|\d+)\s*[步项](?=\s*(?:check|检查))/gi,
		skipLine: (line) => !line.includes("check"),
	},
	{
		label: "check 步数",
		expected: 14,
		re: /([一二三四五六七八九十]|\d+)\s*步/gi,
		skipLine: (line) => !line.includes("check"),
	},
];
const CHINESE_DIGITS = new Map([
	["一", 1],
	["二", 2],
	["三", 3],
	["四", 4],
	["五", 5],
	["六", 6],
	["七", 7],
	["八", 8],
	["九", 9],
	["十", 10],
]);

function listFiles(dir) {
	const out = [];
	for (const entry of readdirSync(dir)) {
		const path = join(dir, entry);
		if (statSync(path).isDirectory()) out.push(...listFiles(path));
		else out.push(path);
	}
	return out;
}

function listDirs(dir) {
	const out = [dir];
	for (const entry of readdirSync(dir)) {
		const path = join(dir, entry);
		if (statSync(path).isDirectory()) out.push(...listDirs(path));
	}
	return out;
}

/** GitHub-style heading slug: lowercase, drop punctuation, spaces to hyphens. */
function headingSlug(text) {
	return text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, "")
		.replace(/\s+/g, "-");
}

function headingSlugs(markdown) {
	const slugs = new Set();
	const duplicates = new Map();
	let inFence = false;
	for (const line of markdown.split("\n")) {
		if (line.trimStart().startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		const match = /^(#{1,6})\s+(.*)$/.exec(line);
		if (!match) continue;
		let slug = headingSlug(match[2].replace(/`/g, ""));
		if (duplicates.has(slug)) {
			const n = duplicates.get(slug) + 1;
			duplicates.set(slug, n);
			slug = `${slug}-${n}`;
		} else {
			duplicates.set(slug, 0);
		}
		slugs.add(slug);
	}
	return slugs;
}

function stripCodeFences(markdown) {
	return markdown
		.split("\n")
		.reduce(
			(acc, line) => {
				if (line.trimStart().startsWith("```")) acc.fence = !acc.fence;
				if (!acc.fence) acc.lines.push(line);
				return acc;
			},
			{ fence: false, lines: [] },
		)
		.lines.join("\n");
}

function checkSvg(path, errors, root) {
	const rel = relative(root, path);
	const text = readFileSync(path, "utf8");
	const trimmed = text.trim();
	if (!trimmed.startsWith("<svg ") || !trimmed.endsWith("</svg>")) {
		errors.push(`${rel}: SVG must be a single root <svg> element`);
		return;
	}
	for (const attr of ["xmlns=", "width=", "height=", "viewBox=", 'role="img"']) {
		if (!text.includes(attr)) errors.push(`${rel}: SVG missing ${attr}`);
	}
	if (!text.includes("<title")) errors.push(`${rel}: SVG missing <title> (accessibility metadata)`);
	if (!text.includes("<desc")) errors.push(`${rel}: SVG missing <desc> (accessibility metadata)`);
	for (const match of text.matchAll(/(?:tag\s+|@\s*|（)(v\d+\.\d+\.\d+)/g)) {
		if (match[1] !== BASELINE_TAG) {
			errors.push(`${rel}: SVG contains stale version stamp "${match[0]}" (expected ${BASELINE_TAG})`);
		}
	}
}

function checkTablesAndLineRefs(rel, text, errors) {
	const lines = text.split("\n");
	let inFence = false;
	let evidenceCol = -1;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const trimmed = line.trim();
		if (trimmed.startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		// Leaked bare line ranges like `:160-166` or `:171-176`
		if (/(?:^|[\s（(，,、]):\d{2,4}(?:-\d{2,4})?(?=[\s）)，,。;；、]|$)/.test(line)) {
			errors.push(`${rel}:${i + 1}: leaked line number reference: ${trimmed}`);
		}
		// Split Markdown table: standalone `[E###](...)` line between two table rows
		if (/^\[E\d+\]\([^)]+\)\s*$/.test(trimmed)) {
			let prev = i - 1;
			while (prev >= 0 && lines[prev].trim() === "") prev -= 1;
			let next = i + 1;
			while (next < lines.length && lines[next].trim() === "") next += 1;
			if (prev >= 0 && next < lines.length && lines[prev].trim().startsWith("|") && lines[next].trim().startsWith("|")) {
				errors.push(`${rel}:${i + 1}: standalone claim splits Markdown table: ${trimmed}`);
			}
		}
		// Empty `依据` cell in Markdown tables
		if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
			const cells = trimmed.slice(1, -1).split("|").map((c) => c.trim());
			if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
			const idx = cells.indexOf("依据");
			if (idx >= 0) {
				evidenceCol = idx;
				continue;
			}
			if (evidenceCol >= 0 && evidenceCol < cells.length) {
				const val = cells[evidenceCol];
				if (val === "" || val === "、" || val === "，") {
					errors.push(`${rel}:${i + 1}: empty 依据 table cell: ${trimmed}`);
				}
			}
		} else {
			evidenceCol = -1;
		}
	}
}

function isContentPage(rel) {
	const top = rel.split(/[\\/]/)[0];
	return CONTENT_DIRS.has(top) && rel.endsWith(".md");
}

function parseCount(value) {
	if (/^\d+$/.test(value)) return Number(value);
	if (value === "十") return 10;
	if (value.length === 2 && value[0] === "十") return 10 + (CHINESE_DIGITS.get(value[1]) ?? NaN);
	if (value.length === 2 && value[1] === "十") return (CHINESE_DIGITS.get(value[0]) ?? NaN) * 10;
	return CHINESE_DIGITS.get(value) ?? NaN;
}

function checkEmptyReferences(rel, text, errors) {
	const lines = text.split("\n");
	let inFence = false;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index];
		if (line.trimStart().startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		for (const { re, message } of EMPTY_REF_PATTERNS) {
			if (re.test(line)) errors.push(`${rel}:${index + 1}: ${message}: ${line.trim()}`);
		}
	}
}

function checkLinkLabels(rel, text, errors) {
	const link = /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
	for (const match of text.matchAll(link)) {
		const label = match[1].trim();
		if (!/^\d{2}$/.test(label)) continue;
		const target = match[2];
		if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
		const pathPart = target.split("#", 1)[0];
		const base = pathPart.split(/[\\/]/).pop() ?? "";
		const targetNumber = /^(\d{2})-/.exec(base);
		if (targetNumber && targetNumber[1] !== label) {
			errors.push(`${rel}: link label [${label}] does not match target page ${targetNumber[1]} (${target})`);
		}
	}
}

function checkClaims(rel, text, claims, errors) {
	if (!claims.available) return;
	const cited = new Set();
	for (const match of text.matchAll(/\[(E\d+)\]/g)) {
		const id = match[1];
		cited.add(id);
		if (!claims.ids.has(id)) errors.push(`${rel}: unknown claim [${id}]`);
	}
	for (const id of claims.byPage.get(rel) ?? []) {
		if (!cited.has(id)) errors.push(`${rel}: claim [${id}] is registered for this page but not cited`);
	}
}

function checkCountFacts(rel, text, errors) {
	const lines = text.split("\n");
	let inFence = false;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index];
		if (line.trimStart().startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		for (const fact of COUNT_FACTS) {
			if (fact.skipLine?.(line)) continue;
			for (const match of line.matchAll(fact.re)) {
				const count = parseCount(match[1]);
				if (count === 1) continue;
				if (count !== fact.expected) {
					errors.push(`${rel}:${index + 1}: ${fact.label} count ${match[1]} (${count}) does not match baseline ${fact.expected}`);
				}
			}
		}
	}
}

function checkFile(path, errors, claims, root) {
	const rel = relative(root, path);
	let bytes;
	try {
		bytes = readFileSync(path);
	} catch (error) {
		errors.push(`${rel}: unreadable (${error.message})`);
		return;
	}
	let text;
	try {
		text = STRICT_DECODER.decode(bytes);
	} catch {
		errors.push(`${rel}: not strict UTF-8`);
		return;
	}
	if (text.startsWith("\uFEFF")) errors.push(`${rel}: has UTF-8 BOM`);
	if (!text.endsWith("\n")) errors.push(`${rel}: missing trailing newline`);
	else if (text.endsWith("\n\n")) errors.push(`${rel}: more than one trailing newline`);

	if (path.endsWith(".svg")) {
		checkSvg(path, errors, root);
		return;
	}
	if (!path.endsWith(".md")) return;

	if (isContentPage(rel)) {
		checkEmptyReferences(rel, text, errors);
		checkTablesAndLineRefs(rel, text, errors);
		checkLinkLabels(rel, stripCodeFences(text), errors);
		checkClaims(rel, text, claims, errors);
		checkCountFacts(rel, text, errors);
	}

	for (const match of stripCodeFences(text).matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
		const target = match[1];
		const resolved = resolve(dirname(path), target);
		if (!target.endsWith(".svg")) {
			errors.push(`${rel}: image reference must point to a .svg file: ${target}`);
			continue;
		}
		if (!existsSync(resolved)) {
			errors.push(`${rel}: image reference target does not exist: ${target}`);
			continue;
		}
		if (!resolved.includes(`${sep}figures${sep}`)) {
			errors.push(`${rel}: image reference must live in a figures directory: ${target}`);
		}
	}

	const links = stripCodeFences(text).matchAll(/(?<!\!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g);
	for (const match of links) {
		const target = match[1];
		if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) {
			if (target.startsWith("#")) {
				const slugs = headingSlugs(text);
				if (!slugs.has(target.slice(1))) errors.push(`${rel}: in-page anchor ${target} has no matching heading`);
			} else if (!PINNED_EXTERNAL.test(target)) {
				errors.push(`${rel}: external link outside pinned ${BASELINE_TAG} baseline: ${target}`);
			}
			continue;
		}
		const [pathPart, fragment] = target.split("#", 2);
		const resolved = resolve(dirname(path), pathPart);
		let targetStat;
		try {
			targetStat = statSync(resolved);
		} catch {
			errors.push(`${rel}: relative link target does not exist: ${target}`);
			continue;
		}
		if (!targetStat.isFile()) {
			errors.push(`${rel}: relative link target is not a file: ${target}`);
			continue;
		}
		if (fragment !== undefined && resolved.endsWith(".md")) {
			const slugs = headingSlugs(STRICT_DECODER.decode(readFileSync(resolved)));
			if (!slugs.has(fragment)) errors.push(`${rel}: anchor #${fragment} not found in ${relative(root, resolved)}`);
		}
	}
}

function loadClaims(root) {
	const file = join(root, "_evidence", "claims.json");
	const empty = { available: false, ids: new Set(), byPage: new Map(), duplicates: [], missingPages: [] };
	if (!existsSync(file)) return empty;
	const data = JSON.parse(readFileSync(file, "utf8"));
	const entries = Array.isArray(data) ? data : Array.isArray(data.entries) ? data.entries : [];
	const ids = new Set();
	const byPage = new Map();
	const duplicates = [];
	const missingPages = [];
	for (const entry of entries) {
		const id = entry?.id;
		const page = entry?.page;
		if (typeof id !== "string" || !/^E\d+$/.test(id)) continue;
		if (ids.has(id)) duplicates.push(id);
		ids.add(id);
		if (typeof page !== "string") continue;
		if (!existsSync(join(root, page))) missingPages.push({ id, page });
		const list = byPage.get(page) ?? [];
		list.push(id);
		byPage.set(page, list);
	}
	return { available: true, ids, byPage, duplicates, missingPages };
}

export function verifyCorpus(root = CORPUS_ROOT) {
	const errors = [];
	const claims = loadClaims(root);
	for (const id of claims.duplicates) errors.push(`_evidence/claims.json: duplicate claim id ${id}`);
	for (const { id, page } of claims.missingPages) errors.push(`_evidence/claims.json: claim ${id} points to missing page ${page}`);
	for (const dir of listDirs(root)) {
		try {
			if (!statSync(join(dir, "README.md")).isFile()) {
				errors.push(`${relative(root, dir) || "."}: README.md is not a regular file`);
			}
		} catch {
			errors.push(`${relative(root, dir) || "."}: directory has no README.md`);
		}
	}
	const files = listFiles(root);
	for (const file of files) {
		checkFile(file, errors, claims, root);
	}
	const referenced = new Set();
	for (const file of files) {
		if (!file.endsWith(".md")) continue;
		const text = stripCodeFences(readFileSync(file, "utf8"));
		for (const match of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
			referenced.add(resolve(dirname(file), match[1]));
		}
	}
	for (const file of files) {
		if (file.endsWith(".svg") && !referenced.has(file)) {
			errors.push(`${relative(root, file)}: figure is not referenced by any Markdown page`);
		}
	}
	for (const dir of listDirs(root)) {
		if (dir.endsWith(`${sep}figures`) && existsSync(join(dir, "README.md"))) {
			const readmeText = readFileSync(join(dir, "README.md"), "utf8");
			for (const entry of readdirSync(dir)) {
				if (entry.endsWith(".svg") && !readmeText.includes(entry)) {
					errors.push(`${relative(root, join(dir, "README.md"))}: figures/README.md omits ${entry}`);
				}
			}
		}
	}
	return { ok: errors.length === 0, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const { ok, errors } = verifyCorpus();
	if (!ok) {
		console.error(`Corpus verification failed with ${errors.length} error(s):`);
		for (const error of errors) console.error(`  ${error}`);
		process.exit(1);
	}
	console.log(`Corpus structure verified: ${listFiles(CORPUS_ROOT).length} files, all rules pass.`);
}

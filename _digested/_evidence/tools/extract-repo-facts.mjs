#!/usr/bin/env node
/**
 * Extracts machine-verified ground-truth facts for a pinned pi-mono git tag.
 *
 * Reads exclusively from `git ls-tree <tag>` and `git show <tag>:<path>` so no
 * numbers or inventories are hand-copied. Writes `<out>` JSON.
 *
 * usage: node extract-repo-facts.mjs [--tag v1.10.0] [--repo .] [--out <path>]
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
function option(name, fallback) {
	const index = args.indexOf(`--${name}`);
	return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(option("repo", resolve(here, "../../..")));
const tag = option("tag", "v1.10.0");
const out = resolve(option("out", resolve(here, `../repo-facts.${tag}.json`)));

function git(...cmd) {
	return execFileSync("git", ["-C", repo, ...cmd], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
}

function show(path) {
	return git("show", `${tag}:${path}`);
}

const commit = git("rev-list", "-n", "1", tag).trim();
const treeFiles = git("ls-tree", "-r", "--name-only", tag).split("\n").filter(Boolean);
const treeSet = new Set(treeFiles);

// 1. Packages
const pkgDirs = [...new Set(treeFiles.filter((f) => f.startsWith("packages/")).map((f) => f.split("/").slice(0, 2).join("/")))].sort();
const packages = [];
for (const dir of pkgDirs) {
	const manifestPath = `${dir}/package.json`;
	if (!treeSet.has(manifestPath)) continue;
	const pkg = JSON.parse(show(manifestPath));
	const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.optionalDependencies ?? {}), ...(pkg.peerDependencies ?? {}) };
	const internalDeps = Object.entries(allDeps)
		.filter(([k]) => k.startsWith("@earendil-works/"))
		.map(([k, v]) => ({ name: k, version: v }))
		.sort((a, b) => a.name.localeCompare(b.name));
	const exportsList =
		pkg.exports && typeof pkg.exports === "object"
			? Object.keys(pkg.exports).filter((k) => k !== "./package.json")
			: [];
	const srcTsFiles = treeFiles.filter((f) => f.startsWith(`${dir}/src/`) && (f.endsWith(".ts") || f.endsWith(".tsx")));
	const docsMdFiles = treeFiles.filter((f) => f.startsWith(`${dir}/docs/`) && f.endsWith(".md"));
	const testFiles = treeFiles.filter(
		(f) => f.startsWith(`${dir}/test/`) && (f.endsWith(".test.ts") || f.endsWith(".test.mjs") || f.endsWith(".eval.ts")),
	);
	packages.push({
		dir,
		name: pkg.name,
		version: pkg.version,
		private: Boolean(pkg.private),
		exportsCount: exportsList.length,
		exports: exportsList,
		internalDeps,
		srcTsCount: srcTsFiles.length,
		docsMdCount: docsMdFiles.length,
		testFileCount: testFiles.length,
	});
}

// 2. Apps
const appDirs = [...new Set(treeFiles.filter((f) => f.startsWith("apps/")).map((f) => f.split("/").slice(0, 2).join("/")))].sort();
const apps = [];
for (const dir of appDirs) {
	const files = treeFiles.filter((f) => f.startsWith(`${dir}/`));
	const tsTsx = files.filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"));
	const docsMd = files.filter((f) => f.startsWith(`${dir}/docs/`) && f.endsWith(".md"));
	const pluginDirs = [
		...new Set(
			files
				.filter((f) => f.startsWith(`${dir}/plugins/`))
				.map((f) => f.split("/")[3])
				.filter((name) => name && !name.includes(".")),
		),
	].sort();
	let internalDeps = [];
	const manifestPath = `${dir}/package.json`;
	if (treeSet.has(manifestPath)) {
		const pkg = JSON.parse(show(manifestPath));
		const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
		internalDeps = Object.entries(allDeps)
			.filter(([k]) => k.startsWith("@earendil-works/"))
			.map(([k, v]) => ({ name: k, version: v }))
			.sort((a, b) => a.name.localeCompare(b.name));
	}
	apps.push({
		dir,
		totalTrackedFiles: files.length,
		tsTsxCount: tsTsx.length,
		docsMdCount: docsMd.length,
		pluginDirsCount: pluginDirs.length,
		internalDeps,
	});
}

// Reverse dependency maps
function dependentsOf(pkgName) {
	const pkgDeps = packages.filter((p) => p.internalDeps.some((d) => d.name === pkgName)).map((p) => p.dir);
	const appDeps = apps.filter((a) => a.internalDeps.some((d) => d.name === pkgName)).map((a) => a.dir);
	return { packages: pkgDeps, apps: appDeps };
}

// 3. Workflows & .pi/
const workflows = treeFiles
	.filter((f) => f.startsWith(".github/workflows/") && (f.endsWith(".yml") || f.endsWith(".yaml")))
	.map((f) => f.slice(".github/workflows/".length))
	.sort();
const piPrompts = treeFiles
	.filter((f) => f.startsWith(".pi/prompts/") && f.endsWith(".md"))
	.map((f) => f.slice(".pi/prompts/".length))
	.sort();
const piSkills = treeFiles
	.filter((f) => f.startsWith(".pi/skills/") && f.endsWith(".md"))
	.map((f) => f.slice(".pi/skills/".length))
	.sort();
const piExtensions = treeFiles
	.filter((f) => f.startsWith(".pi/extensions/") && f.endsWith(".ts"))
	.map((f) => f.slice(".pi/extensions/".length))
	.sort();

// 4. AGENTS.md
const agentsMd = show("AGENTS.md");
const agentsLines = agentsMd.trimEnd().split("\n");
const agentsSections = agentsLines.filter((l) => /^##\s+/.test(l)).map((l) => l.replace(/^##\s+/, "").trim());
const agentsWords = agentsMd.trim().split(/\s+/).filter(Boolean).length;

// 5. Root package.json check pipeline (scripts/check.mjs STEPS in v1.11.0+)
const rootPkg = JSON.parse(show("package.json"));
let checkSteps = [];
if (treeSet.has("scripts/check.mjs")) {
	const checkSrc = show("scripts/check.mjs");
	const stepsBlock = checkSrc.match(/const STEPS = \[([\s\S]*?)\n\];/);
	if (stepsBlock) {
		checkSteps = [...stepsBlock[1].matchAll(/\[\s*"([^"]+)"\s*,\s*(?:ROOT|ROAM)\s*,/g)].map((m) => m[1]);
	}
} else {
	checkSteps = rootPkg.scripts.check.split(/\s*&&\s*/).map((s) => s.trim());
}

// 6. check-entry-graphs.mjs budgets
const entryGraphSrc = show("scripts/check-entry-graphs.mjs");
const budgetsMatch = entryGraphSrc.match(/const BUDGETS = (\{[\s\S]*?\n\});/);
const budgetsObj = budgetsMatch ? Function(`"use strict"; return (${budgetsMatch[1]});`)() : {};
const entryGraphEntries = [];
for (const [pkgDir, entries] of Object.entries(budgetsObj)) {
	for (const [entry, spec] of Object.entries(entries)) {
		entryGraphEntries.push({ pkgDir, entry, maxFiles: spec.maxFiles, overrides: spec.overrides ? Object.keys(spec.overrides) : [] });
	}
}

// 7. Install-lock allowlist
const installLockSrc = show("scripts/generate-coding-agent-install-lock.mjs");
const allowlistMatches = [...installLockSrc.matchAll(/\[\s*"([^"@]+@[^"]+)"\s*,/g)].map((m) => m[1]);

// 8. Vitest configs
const vitestConfigs = treeFiles
	.filter((f) => f === "vitest.base.ts" || /^packages\/.*vitest.*\.ts$/.test(f))
	.sort();

// 9. ExtensionAPI & coding-agent runtime facts
const extTypesSrc = show("packages/coding-agent/src/core/extensions/types.ts");
const onOverloads = [...extTypesSrc.matchAll(/^\ton\(/gm)].length;
const virtualModSrc = show("packages/coding-agent/src/core/extensions/virtual-modules.ts");
const virtualModules = [...virtualModSrc.matchAll(/^\s*(?:"([^"]+)"|([a-zA-Z0-9_$-]+))\s*:\s*bundled/gm)].map((m) => m[1] ?? m[2]);
const builtinExtensions = [
	...new Set(
		treeFiles
			.filter((f) => f.startsWith("packages/coding-agent/src/extensions/"))
			.map((f) => f.split("/")[4])
			.filter((n) => n && !n.includes(".")),
	),
].sort();
const codingAgentDocsCount = treeFiles.filter((f) => f.startsWith("packages/coding-agent/docs/") && f.endsWith(".md")).length;

// 10. Settings & keybindings & default models
const settingsDefaultsSrc = show("packages/coding-agent/src/core/settings-defaults.ts");
const inlineBudgetMatch = settingsDefaultsSrc.match(/inlineBudget:\s*(\d+)/);
const cacheWarmingMatch = settingsDefaultsSrc.match(/cacheWarming:\s*"([^"]+)"/);

const keybindingsSrc = show("packages/coding-agent/src/core/keybindings.ts");
const appKeybindings = [...keybindingsSrc.matchAll(/"(app\.[^"]+)":\s*\{/g)].map((m) => m[1]);

const modelResolverSrc = show("packages/coding-agent/src/core/model-resolver.ts");
const defaultModelsMatch = modelResolverSrc.match(/defaultModelPerProvider[^=]*=\s*(\{[\s\S]*?\n\});/);
const defaultModels = defaultModelsMatch ? Function(`"use strict"; return (${defaultModelsMatch[1]});`)() : {};

// 11. Protocol & version constants
const chordErrorsSrc = show("packages/chord/src/data/errors.ts");
const chordProtocolVersion = Number(chordErrorsSrc.match(/PROTOCOL_VERSION\s*=\s*(\d+)/)?.[1] ?? 0);
const codemodeSrc = show("packages/durable/src/codemode/codemode.ts");
const codemodeModuleVersion = Number(codemodeSrc.match(/CODEMODE_MODULE_VERSION\s*=\s*(\d+)/)?.[1] ?? 0);
const sessionMgrSrc = show("packages/coding-agent/src/core/session-manager.ts");
const currentSessionVersion = Number(sessionMgrSrc.match(/CURRENT_SESSION_VERSION\s*=\s*(\d+)/)?.[1] ?? 0);
const mcpRunSrc = show("packages/coding-agent/test/mcp-conformance/run.ts");
const mcpModesMatch = mcpRunSrc.match(/const MODES\s*=\s*\[([^\]]+)\]/);
const mcpConformanceVersions = mcpModesMatch ? [...mcpModesMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
const durablePkg = packages.find((p) => p.dir === "packages/durable");
const durableStorageBackends = [
	...new Set(
		(durablePkg?.exports ?? [])
			.filter((e) => e.startsWith("./storage/"))
			.map((e) => e.split("/")[2]),
	),
].sort();
const durableMigrationsSrc = show("packages/durable/src/storage/sqlite/migrations.ts");
const durableSqliteVersions = [...durableMigrationsSrc.matchAll(/version:\s*(\d+)/g)].map((m) => Number(m[1]));
const durableSqliteLatestSchema = Math.max(0, ...durableSqliteVersions);
const durableHarnessFilesCount = treeFiles.filter((f) => f.startsWith("packages/durable/src/harness/") && f.endsWith(".ts")).length;
const durableSpecLines = show("packages/durable/docs/spec.md").trimEnd().split("\n").length;

const aiApiFiles = treeFiles.filter((f) => f.startsWith("packages/ai/src/api/") && f.endsWith(".ts"));
const aiLazyApiFiles = aiApiFiles.filter((f) => f.endsWith(".lazy.ts"));
const aiAuthFiles = treeFiles.filter((f) => f.startsWith("packages/ai/src/auth/") && f.endsWith(".ts"));
const aiOauthFiles = aiAuthFiles.filter((f) => f.startsWith("packages/ai/src/auth/oauth/"));
const fauxLines = show("packages/ai/src/providers/faux.ts").trimEnd().split("\n").length;
const roamDir = treeSet.has("apps/roam/package.json") ? "apps/roam" : "apps/p4";
const roamMutationsFiles = treeFiles.filter((f) => f.startsWith(`${roamDir}/`) && f.endsWith("/mutations.ts")).sort();
const roamDecisionsPath = `${roamDir}/docs/things-decisions.md`;
const roamDecisionsSrc = treeSet.has(roamDecisionsPath) ? show(roamDecisionsPath) : "";
const roamDecisionNumbers = [...roamDecisionsSrc.matchAll(/^(\d+)\.\s+(?:DECIDED|SUPERSEDED|OPEN|DEFERRED)/gm)].map((m) =>
	Number(m[1]),
);
const roamMaxDecision = Math.max(0, ...roamDecisionNumbers);

const facts = {
	generatedBy: "_digested/_evidence/tools/extract-repo-facts.mjs",
	baseline: { tag, commit },
	counts: {
		packages: packages.length,
		publicPackages: packages.filter((p) => !p.private).length,
		apps: apps.length,
		workflows: workflows.length,
		piPrompts: piPrompts.length,
		piSkills: piSkills.length,
		piExtensions: piExtensions.length,
		checkSteps: checkSteps.length,
		entryGraphPackages: Object.keys(budgetsObj).length,
		entryGraphDeclaredEntries: entryGraphEntries.length,
		vitestConfigs: vitestConfigs.length,
		extensionApiOnOverloads: onOverloads,
		builtinExtensions: builtinExtensions.length,
		codingAgentDocsMd: codingAgentDocsCount,
		durableStorageBackends: durableStorageBackends.length,
		durableHarnessFiles: durableHarnessFilesCount,
		durableSpecLines,
		aiApiFiles: aiApiFiles.length,
		aiLazyApiFiles: aiLazyApiFiles.length,
		aiAuthFiles: aiAuthFiles.length,
		aiOauthFiles: aiOauthFiles.length,
		fauxLines,
		roamMutationsFiles: roamMutationsFiles.length,
		roamMaxDecision,
	},
	agentsMd: {
		lines: agentsLines.length,
		words: agentsWords,
		sectionCount: agentsSections.length,
		sections: agentsSections,
	},
	packages,
	apps,
	reverseDeps: {
		"@earendil-works/pi-schema": dependentsOf("@earendil-works/pi-schema"),
		"@earendil-works/pi-durable": dependentsOf("@earendil-works/pi-durable"),
		"@earendil-works/chord": dependentsOf("@earendil-works/chord"),
		"@earendil-works/pi-env": dependentsOf("@earendil-works/pi-env"),
		"@earendil-works/pi-mcp": dependentsOf("@earendil-works/pi-mcp"),
	},
	workflows,
	piCustomizations: { prompts: piPrompts, skills: piSkills, extensions: piExtensions },
	checkPipeline: checkSteps,
	entryGraphBudgets: entryGraphEntries,
	installLockAllowlist: allowlistMatches,
	vitestConfigs,
	extensionRuntime: {
		onOverloads,
		virtualModules,
		builtinExtensions,
	},
	settingsDefaults: {
		codemodeInlineBudget: inlineBudgetMatch ? Number(inlineBudgetMatch[1]) : null,
		cacheWarming: cacheWarmingMatch ? cacheWarmingMatch[1] : null,
	},
	appKeybindings,
	defaultModels,
	protocolVersions: {
		chordProtocolVersion,
		codemodeModuleVersion,
		currentSessionVersion,
		mcpConformanceVersions,
		durableStorageBackends,
		durableSqliteLatestSchema,
	},
};

writeFileSync(out, `${JSON.stringify(facts, null, 2)}\n`);
console.log(`Extracted repo facts for ${tag} (${commit.slice(0, 9)}) -> ${out}`);
console.log(JSON.stringify(facts.counts, null, 2));

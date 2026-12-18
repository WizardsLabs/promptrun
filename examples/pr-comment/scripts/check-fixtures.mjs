#!/usr/bin/env node
/**
 * Offline demo of the PR comment reporter using a committed RunResult fixture.
 * Does not call GitHub or LLMs — safe for CI.
 *
 * Usage (from examples/pr-comment):
 *   node scripts/check-fixtures.mjs
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

function loadReporters() {
  try {
    return require("@promptrun/reporters");
  } catch {
    return require(join(root, "../../packages/reporters/dist/index.js"));
  }
}

function loadCore() {
  try {
    return require("@promptrun/core");
  } catch {
    return require(join(root, "../../packages/core/dist/index.js"));
  }
}

const { formatPrComment, PR_COMMENT_MARKER } = loadReporters();
const { RunResultSchema } = loadCore();

const fixturePath = join(root, "fixtures/sample-run.json");
const raw = JSON.parse(readFileSync(fixturePath, "utf8"));
const parsed = RunResultSchema.safeParse(raw);
if (!parsed.success) {
  console.error("Invalid fixture:", parsed.error.message);
  process.exit(2);
}

const body = formatPrComment(parsed.data);

const checks = [
  ["sticky marker", body.startsWith(PR_COMMENT_MARKER)],
  ["status failed", body.includes("`failed`")],
  ["passed count", body.includes("| **Passed** | 1 / 3 |")],
  ["failed count", body.includes("| **Failed** | 1 |")],
  ["flaky count", body.includes("| **Flaky** | 1 |")],
  ["app cost", body.includes("| **App cost** | $0.000470 |")],
  ["judge cost", body.includes("| **Judge cost** | $0.000500 |")],
  ["total cost", body.includes("| **Total cost** | $0.000970 |")],
  ["lists flaky case", body.includes("shipping ETA is stable")],
  ["lists failed case", body.includes("returns flow is polite")],
  ["assertion message", body.includes("tone was curt")],
];

let failed = 0;
for (const [name, ok] of checks) {
  if (ok) {
    console.log(`✓ ${name}`);
  } else {
    console.error(`✗ ${name}`);
    failed += 1;
  }
}

if (failed) {
  console.error("\nFormatted body was:\n");
  console.error(body);
  process.exit(1);
}

// Also exercise CLI dry-run against the same fixture (no gh / no network).
const cliCandidates = [
  join(root, "../../packages/cli/bin/promptrun.mjs"),
  join(root, "node_modules/@promptrun/cli/bin/promptrun.mjs"),
];
const cli = cliCandidates.find((p) => {
  try {
    readFileSync(p);
    return true;
  } catch {
    return false;
  }
});

if (cli) {
  const dir = mkdtempSync(join(tmpdir(), "promptrun-pr-comment-"));
  const out = join(dir, "comment.md");
  try {
    const r = spawnSync(
      process.execPath,
      [
        cli,
        "comment-pr",
        "--results",
        fixturePath,
        "--dry-run",
        "--out",
        out,
      ],
      { encoding: "utf8" },
    );
    if (r.status !== 0) {
      console.error("CLI dry-run failed:", r.stderr || r.stdout);
      process.exit(1);
    }
    const written = readFileSync(out, "utf8");
    if (!written.startsWith(PR_COMMENT_MARKER)) {
      console.error("CLI dry-run body missing sticky marker");
      process.exit(1);
    }
    console.log("✓ CLI comment-pr --dry-run");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} else {
  console.log("↷ CLI binary not found (skip dry-run; reporters check still passed)");
}

console.log("\nAll pr-comment fixture checks passed.");

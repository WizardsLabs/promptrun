#!/usr/bin/env node
/**
 * Offline demo of the baseline regression gate using committed RunResult fixtures.
 * Does not call LLMs — safe for CI.
 *
 * Usage (from examples/ci-baseline):
 *   node scripts/check-fixtures.mjs
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

/** Resolve @promptrun/core from workspace (built dist). */
function loadCore() {
  try {
    return require("@promptrun/core");
  } catch {
    // Fall back when run from monorepo root without workspace link resolution quirks
    return require(join(root, "../../packages/core/dist/index.js"));
  }
}

const {
  compareBaseline,
  RunResultSchema,
  printBaselineCompare,
} = loadCore();

function loadFixture(name) {
  const path = join(root, "fixtures", name);
  const raw = JSON.parse(readFileSync(path, "utf8"));
  const parsed = RunResultSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`Invalid fixture ${name}:`, parsed.error.message);
    process.exit(2);
  }
  return { path: `fixtures/${name}`, result: parsed.data };
}

const baseline = loadFixture("baseline.json");
const regress = loadFixture("current-regress.json");

// 1) Same-as-baseline must pass
const self = compareBaseline(baseline.result, baseline.result);
printBaselineCompare(self, baseline.path);
if (!self.ok) {
  console.error("Expected baseline vs itself to pass");
  process.exit(1);
}
console.log("✓ baseline vs itself: ok");

// 2) Regressed fixture must fail on pass-rate and cost
const bad = compareBaseline(regress.result, baseline.result, {
  maxPassRateDrop: 0,
  maxCostIncrease: 0,
});
printBaselineCompare(bad, baseline.path);
if (bad.ok) {
  console.error("Expected current-regress vs baseline to fail");
  process.exit(1);
}
const kinds = new Set(bad.regressions.map((r) => r.kind));
if (!kinds.has("pass-rate") || !kinds.has("cost")) {
  console.error(
    "Expected both pass-rate and cost regressions, got:",
    [...kinds],
  );
  process.exit(1);
}
console.log("✓ current-regress vs baseline: correctly fails (pass-rate + cost)");

// 3) Generous thresholds allow the same regress fixture
const allowed = compareBaseline(regress.result, baseline.result, {
  maxPassRateDrop: 0.6,
  maxCostIncrease: 2,
});
if (!allowed.ok) {
  console.error("Expected generous thresholds to pass");
  process.exit(1);
}
console.log("✓ current-regress with loose thresholds: ok");

console.log("\nAll ci-baseline fixture checks passed.");

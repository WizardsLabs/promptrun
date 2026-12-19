#!/usr/bin/env node
/**
 * Keep the published PromptRun install lean.
 *
 * npm publishes one package: `@wizardslabs/promptrun` (zod, commander, tsx).
 * `@promptrun/core`, `@promptrun/cli`, and `@promptrun/reporters` are private
 * workspace sources vendored into that tarball. Their runtime deps stay on
 * the same allow-list (no provider SDKs, no Next/Chromium).
 *
 * Prints a short install-size note for CI logs (dependency count + pack
 * tarball bytes when `npm pack` is available).
 *
 * Heavy UI (`@promptrun/runner-ui`) stays out of `npm install @wizardslabs/promptrun`.
 * Provider judges/targets use native `fetch` — install `openai` / Anthropic
 * SDKs only if *your* app needs them, not for PromptRun itself.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

/** Packages that must stay slim. `@wizardslabs/promptrun` is the npm install. */
const PUBLISHED = {
  "@wizardslabs/promptrun": {
    dir: "packages/promptrun",
    allowedDependencies: new Set(["zod", "commander", "tsx"]),
  },
  "@promptrun/core": {
    dir: "packages/core",
    allowedDependencies: new Set(["zod"]),
  },
  "@promptrun/reporters": {
    dir: "packages/reporters",
    allowedDependencies: new Set(["@promptrun/core"]),
  },
  "@promptrun/cli": {
    dir: "packages/cli",
    allowedDependencies: new Set([
      "@promptrun/core",
      "@promptrun/reporters",
      "commander",
      "tsx",
    ]),
  },
};

/**
 * Names / prefixes that must never appear as runtime deps of published packages.
 * (DevDeps like vitest are fine; this list is for dependencies + optionalDependencies.)
 */
const BANNED_RUNTIME = [
  /^openai$/,
  /^@openai\//,
  /^@anthropic-ai\//,
  /^anthropic$/,
  /^@ai-sdk\//,
  /^ai$/,
  /^langchain$/,
  /^@langchain\//,
  /^llamaindex$/,
  /^@llamaindex\//,
  /^next$/,
  /^react$/,
  /^react-dom$/,
  /^playwright$/,
  /^playwright-core$/,
  /^@playwright\//,
  /^puppeteer$/,
  /^puppeteer-core$/,
  /^chromium-bidi$/,
  /^electron$/,
  /^@opentelemetry\/sdk-/,
  /^@opentelemetry\/auto-instrumentations-/,
];

const failures = [];
const notes = [];

function isBanned(name) {
  return BANNED_RUNTIME.some((re) => re.test(name));
}

function readPkg(dir) {
  const file = join(root, dir, "package.json");
  return JSON.parse(readFileSync(file, "utf8"));
}

function checkPublishedPackage(name, cfg) {
  const pkg = readPkg(cfg.dir);
  if (pkg.name !== name) {
    failures.push(
      `${cfg.dir}/package.json: expected name "${name}", got "${pkg.name}"`,
    );
  }

  const deps = pkg.dependencies ?? {};
  const optional = pkg.optionalDependencies ?? {};
  const allRuntime = { ...deps, ...optional };

  for (const dep of Object.keys(allRuntime)) {
    if (!cfg.allowedDependencies.has(dep)) {
      failures.push(
        `${name}: unexpected runtime dependency "${dep}" (allow-list: ${[
          ...cfg.allowedDependencies,
        ].join(", ") || "(none)"})`,
      );
    }
    if (isBanned(dep)) {
      failures.push(
        `${name}: banned heavy/provider dependency "${dep}" in runtime deps`,
      );
    }
  }

  // peerDeps may document optional UI; still ban heavy provider SDKs there
  const peers = pkg.peerDependencies ?? {};
  for (const dep of Object.keys(peers)) {
    if (isBanned(dep)) {
      failures.push(
        `${name}: banned heavy/provider peerDependency "${dep}" — PromptRun uses fetch, not SDKs`,
      );
    }
  }

  const peerMeta = pkg.peerDependenciesMeta ?? {};
  for (const [dep, meta] of Object.entries(peerMeta)) {
    if (meta && meta.optional === true && !(dep in peers)) {
      failures.push(
        `${name}: peerDependenciesMeta.${dep}.optional set but "${dep}" missing from peerDependencies`,
      );
    }
  }

  const depCount = Object.keys(deps).length;
  notes.push(`${name}: ${depCount} runtime dependenc${depCount === 1 ? "y" : "ies"} (${Object.keys(deps).join(", ") || "none"})`);
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

function packSizeNote(name, cfg) {
  const dir = join(root, cfg.dir);
  const tmp = mkdtempSync(join(tmpdir(), "promptrun-pack-"));
  try {
    // Prefer npm pack (works without publishing); ignore scripts for speed/safety
    execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--pack-destination", tmp, "--silent"],
      { cwd: dir, stdio: ["ignore", "pipe", "pipe"] },
    );
    const tarballs = readdirSync(tmp).filter((f) => f.endsWith(".tgz"));
    if (!tarballs.length) {
      notes.push(`${name}: pack size unavailable (no tarball)`);
      return;
    }
    let total = 0;
    for (const t of tarballs) total += statSync(join(tmp, t)).size;
    notes.push(`${name}: packed tarball ${formatBytes(total)}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    notes.push(`${name}: pack size skipped (${msg.split("\n")[0]})`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

for (const [name, cfg] of Object.entries(PUBLISHED)) {
  checkPublishedPackage(name, cfg);
}

// Runner-ui is private / optional — ensure it is not a hard dependency of published pkgs
for (const [name, cfg] of Object.entries(PUBLISHED)) {
  const pkg = readPkg(cfg.dir);
  const hard = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.optionalDependencies ?? {}),
  };
  if ("@promptrun/runner-ui" in hard) {
    failures.push(
      `${name}: @promptrun/runner-ui must not be a hard dependency (optional peer / monorepo only)`,
    );
  }
}

if (!failures.length) {
  for (const [name, cfg] of Object.entries(PUBLISHED)) {
    packSizeNote(name, cfg);
  }
}

if (failures.length) {
  console.error("Lean dependency check FAILED:\n");
  for (const f of failures) console.error(`  - ${f}`);
  console.error(
    "\nKeep `promptrun` slim (zod, commander, tsx). Heavy providers/UI are optional for *your* app; see https://promptrunlanding.wizardslabs.com/docs#get-started/install.",
  );
  process.exit(1);
}

console.log("Lean dependency check OK.\n");
console.log("Install-size note (published packages):");
for (const n of notes) console.log(`  - ${n}`);
console.log(
  `\nScanned ${Object.keys(PUBLISHED).length} packages from ${relative(process.cwd(), root) || "."}.`,
);

#!/usr/bin/env node
/**
 * Build the publishable `@wizardslabs/promptrun` package.
 *
 * Workspace packages stay `@promptrun/core`, `@promptrun/cli`, and
 * `@promptrun/reporters` (private). npm publishes `@wizardslabs/promptrun`, so
 * the tarball vendors their build output and rewrites those imports to relative
 * paths. Consumers install one package:
 *
 *   npm install @wizardslabs/promptrun
 *
 * Templates copied into the tarball import `@wizardslabs/promptrun`.
 * The workspace CLI keeps `@promptrun/core` in its own templates so monorepo
 * examples and the published package each share one module instance.
 */

import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const pkgDir = join(root, "packages", "promptrun");
const dist = join(pkgDir, "dist");

const SPECIFIERS = [
  ["@promptrun/core/schema", "core/types/run-result.js"],
  ["@promptrun/reporters", "reporters/index.js"],
  ["@promptrun/core", "core/index.js"],
];

function run(args) {
  execFileSync("pnpm", args, { cwd: root, stdio: "inherit" });
}

run(["--filter", "@promptrun/core", "run", "build"]);
run(["--filter", "@promptrun/reporters", "run", "build"]);
run(["--filter", "@promptrun/cli", "run", "build"]);

function copyFiltered(from, to) {
  cpSync(from, to, {
    recursive: true,
    filter(src) {
      const name = basename(src);
      if (name.endsWith(".map") || name.endsWith(".tsbuildinfo")) return false;
      if (name.endsWith(".test.js") || name.endsWith(".test.d.ts")) return false;
      return true;
    },
  });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
copyFiltered(join(root, "packages", "core", "dist"), join(dist, "core"));
copyFiltered(join(root, "packages", "reporters", "dist"), join(dist, "reporters"));
copyFiltered(join(root, "packages", "cli", "dist"), join(dist, "cli"));

function relSpecifier(fromFile, targetRel) {
  let rel = relative(dirname(fromFile), join(dist, targetRel)).split(sep).join("/");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

function rewriteImports(file) {
  let text = readFileSync(file, "utf8");
  const original = text;
  for (const [spec, targetRel] of SPECIFIERS) {
    const rel = relSpecifier(file, targetRel);
    text = text.replaceAll(`"${spec}"`, `"${rel}"`).replaceAll(`'${spec}'`, `'${rel}'`);
  }
  if (text !== original) writeFileSync(file, text);
}

function walk(dir, accept, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, ent.name);
    if (ent.isDirectory()) walk(path, accept, out);
    else if (accept(ent.name)) out.push(path);
  }
  return out;
}

for (const file of walk(dist, (name) => name.endsWith(".js") || name.endsWith(".d.ts"))) {
  rewriteImports(file);
}

writeFileSync(join(dist, "index.js"), 'export * from "./core/index.js";\n');
writeFileSync(join(dist, "index.d.ts"), 'export * from "./core/index.js";\n');

const templatesDir = join(pkgDir, "templates");
rmSync(templatesDir, { recursive: true, force: true });
cpSync(join(root, "packages", "cli", "templates"), templatesDir, { recursive: true });
for (const file of walk(templatesDir, (name) => name.endsWith(".ts"))) {
  const text = readFileSync(file, "utf8")
    .replaceAll('from "@promptrun/core"', 'from "@wizardslabs/promptrun"')
    .replaceAll("from '@promptrun/core'", "from '@wizardslabs/promptrun'");
  writeFileSync(file, text);
}

cpSync(join(root, "LICENSE"), join(pkgDir, "LICENSE"));

const leftovers = [];
for (const file of walk(dist, (name) => name.endsWith(".js") || name.endsWith(".d.ts"))) {
  const text = readFileSync(file, "utf8");
  if (text.includes('"@promptrun/core') || text.includes("'@promptrun/core") || text.includes('"@promptrun/reporters') || text.includes("'@promptrun/reporters")) {
    leftovers.push(relative(pkgDir, file));
  }
}
if (leftovers.length) {
  console.error("assemble-npm-package: unresolved @promptrun imports:\n");
  for (const file of leftovers) console.error(`  - ${file}`);
  process.exit(1);
}

const required = [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/core/index.js",
  "dist/core/types/run-result.js",
  "dist/reporters/index.js",
  "dist/cli/cli.js",
  "bin/promptrun.mjs",
  "templates/promptrun.config.ts",
  "templates/tests/smoke.llm.ts",
  "LICENSE",
];
for (const rel of required) {
  const path = join(pkgDir, rel);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
    console.error(`assemble-npm-package: missing ${rel}`);
    process.exit(1);
  }
}

const smoke = readFileSync(join(templatesDir, "tests", "smoke.llm.ts"), "utf8");
if (!smoke.includes('from "@wizardslabs/promptrun"') || smoke.includes("@promptrun/core")) {
  console.error("assemble-npm-package: published templates must import \"@wizardslabs/promptrun\"");
  process.exit(1);
}

console.log("Assembled packages/promptrun for npm (name: @wizardslabs/promptrun).");

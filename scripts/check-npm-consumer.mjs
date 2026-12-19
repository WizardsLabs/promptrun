#!/usr/bin/env node
/**
 * Pack `@wizardslabs/promptrun` and install it the way a consumer does:
 *   npm install @wizardslabs/promptrun
 * then init, run, and import the public entry points.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const pkgDir = join(root, "packages", "promptrun");

if (!existsSync(join(pkgDir, "dist", "index.js"))) {
  console.error("packages/promptrun is not built. Run: pnpm build");
  process.exit(1);
}

const packDir = mkdtempSync(join(tmpdir(), "promptrun-pack-"));
const appDir = mkdtempSync(join(tmpdir(), "promptrun-consumer-"));

function run(cmd, args, cwd) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

try {
  run(
    "npm",
    ["pack", "--ignore-scripts", "--pack-destination", packDir],
    pkgDir,
  );
  const tarballs = readdirSync(packDir).filter((name) => name.endsWith(".tgz"));
  if (tarballs.length !== 1) {
    throw new Error(`expected one tarball, found ${tarballs.join(", ") || "none"}`);
  }
  const tarball = join(packDir, tarballs[0]);

  writeFileSync(
    join(appDir, "package.json"),
    JSON.stringify({ name: "promptrun-consumer", private: true, type: "module" }, null, 2),
  );
  run("npm", ["install", "--no-fund", "--no-audit", tarball], appDir);

  const bin = join(appDir, "node_modules", ".bin", "promptrun");
  if (!existsSync(bin)) throw new Error("npm install did not link the promptrun bin");

  const installed = JSON.parse(
    readFileSync(join(appDir, "node_modules", "@wizardslabs", "promptrun", "package.json"), "utf8"),
  );
  if (installed.name !== "@wizardslabs/promptrun") {
    throw new Error(`installed package name is ${installed.name}`);
  }

  const init = run(process.execPath, [bin, "init"], appDir);
  if (!init.includes("Created") && !init.includes("promptrun.config.ts")) {
    throw new Error(`promptrun init produced unexpected output:\n${init}`);
  }
  const smoke = readFileSync(join(appDir, "tests", "smoke.llm.ts"), "utf8");
  if (!smoke.includes('from "@wizardslabs/promptrun"')) {
    throw new Error("scaffolded test does not import @wizardslabs/promptrun");
  }
  if (smoke.includes("@promptrun/")) {
    throw new Error("scaffolded test still imports a scoped @promptrun package");
  }

  const suite = run(process.execPath, [bin, "run", "--reporters", "json"], appDir);
  if (!/3 passed/.test(suite)) {
    throw new Error(`expected 3 passed from promptrun run, got:\n${suite}`);
  }

  const probe = join(appDir, "probe.mjs");
  writeFileSync(
    probe,
    [
      'import { suite, defineConfig, target } from "@wizardslabs/promptrun";',
      'import { writeReports } from "@wizardslabs/promptrun/reporters";',
      'import { RunResultSchema } from "@wizardslabs/promptrun/schema";',
      'import { runCli } from "@wizardslabs/promptrun/cli";',
      "if (typeof suite !== 'function') throw new Error('suite');",
      "if (typeof defineConfig !== 'function') throw new Error('defineConfig');",
      "if (typeof target?.http !== 'function') throw new Error('target.http');",
      "if (typeof writeReports !== 'function') throw new Error('writeReports');",
      "if (typeof RunResultSchema?.parse !== 'function') throw new Error('RunResultSchema');",
      "if (typeof runCli !== 'function') throw new Error('runCli');",
      "console.log('imports ok');",
    ].join("\n"),
  );
  const imported = run(process.execPath, [probe], appDir);
  if (!imported.includes("imports ok")) {
    throw new Error(`import probe failed:\n${imported}`);
  }

  console.log(`npm consumer check OK (${tarballs[0]} → init, run, imports).`);
} catch (err) {
  const stdout = err && typeof err === "object" && "stdout" in err ? err.stdout : "";
  const stderr = err && typeof err === "object" && "stderr" in err ? err.stderr : "";
  console.error("npm consumer check FAILED");
  if (stdout) console.error(stdout);
  if (stderr) console.error(stderr);
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  rmSync(packDir, { recursive: true, force: true });
  rmSync(appDir, { recursive: true, force: true });
}

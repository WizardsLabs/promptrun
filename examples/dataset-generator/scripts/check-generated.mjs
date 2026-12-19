/**
 * Offline CI gate for C4:
 * 1. Regenerate tests/generated.llm.ts from dataset/faq.jsonl
 * 2. Fail if the committed suite drifted
 * 3. Run the suite with mock judge (no network)
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const committedPath = join(root, "tests", "generated.llm.ts");
const datasetPath = join(root, "dataset", "faq.jsonl");

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: root,
    encoding: "utf8",
    env: process.env,
    ...opts,
  });
  if (res.status !== 0) {
    const detail = [res.stdout, res.stderr].filter(Boolean).join("\n");
    throw new Error(
      `${cmd} ${args.join(" ")} failed (exit ${res.status})\n${detail}`,
    );
  }
  return res;
}

const tmp = mkdtempSync(join(tmpdir(), "promptrun-dataset-gen-"));
const regeneratedPath = join(tmp, "generated.llm.ts");

try {
  run("pnpm", [
    "exec",
    "promptrun",
    "generate-tests",
    datasetPath,
    "-o",
    regeneratedPath,
    "--suite",
    "FAQ dataset (generated)",
    "--force",
  ]);

  const committed = readFileSync(committedPath, "utf8");
  const regenerated = readFileSync(regeneratedPath, "utf8");
  if (committed !== regenerated) {
    // Help local fix: rewrite committed file only when PROMPTRUN_UPDATE_GENERATED=1
    if (process.env.PROMPTRUN_UPDATE_GENERATED === "1") {
      writeFileSync(committedPath, regenerated, "utf8");
      console.log("Updated tests/generated.llm.ts from dataset/faq.jsonl");
    } else {
      throw new Error(
        "tests/generated.llm.ts is out of date vs dataset/faq.jsonl.\n" +
          "Run: pnpm --filter dataset-generator generate\n" +
          "Or: PROMPTRUN_UPDATE_GENERATED=1 pnpm --filter dataset-generator test",
      );
    }
  } else {
    console.log("generated.llm.ts matches dataset/faq.jsonl");
  }

  run("pnpm", ["exec", "promptrun", "run"]);

  const docsOut = join(tmp, "from-docs.jsonl");
  run("pnpm", [
    "exec",
    "promptrun",
    "generate-tests",
    "--from-docs",
    "kb",
    "--out",
    docsOut,
    "--count",
    "2",
    "--force",
  ]);
  const generatedDocs = readFileSync(docsOut, "utf8").trim().split("\n");
  if (generatedDocs.length !== 2) {
    throw new Error(`expected 2 document cases, got ${generatedDocs.length}`);
  }
  console.log("dataset-generator offline suite passed");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

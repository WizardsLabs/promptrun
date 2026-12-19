/**
 * Cache off keeps the determinism check. Cache on writes entries, and a
 * second cached run reuses them. Record/replay stays the fixture path.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cacheDir = join(root, ".promptrun", "cache");

function run(args) {
  const res = spawnSync("pnpm", ["exec", "promptrun", "run", ...args], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });
  if (res.status !== 0) {
    throw new Error(
      `promptrun run ${args.join(" ")} failed\n${res.stdout}\n${res.stderr}`,
    );
  }
}

rmSync(cacheDir, { recursive: true, force: true });
run(["--concurrency", "2"]);
if (existsSync(cacheDir) && readdirSync(cacheDir).length > 0) {
  throw new Error("cache wrote entries while cache was off");
}

run(["--concurrency", "2", "--cache"]);
const first = readdirSync(cacheDir);
if (first.length === 0) throw new Error("expected cache entries after --cache");

run(["--concurrency", "2", "--cache"]);
const second = readdirSync(cacheDir);
if (second.length !== first.length) {
  throw new Error("second cached run wrote unexpected cache entries");
}
console.log("concurrency-cache offline suite passed");

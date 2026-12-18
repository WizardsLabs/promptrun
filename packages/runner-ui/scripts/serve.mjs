#!/usr/bin/env node
/**
 * Small launcher used by `promptrun open` (and `pnpm serve`).
 * Prefers a production `next start` when `.next` exists; otherwise `next dev`.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

function readPort(fallback = 4317) {
  const idx = args.indexOf("--port");
  if (idx >= 0 && args[idx + 1]) {
    const n = Number.parseInt(args[idx + 1], 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const fromEnv = Number.parseInt(process.env.PORT ?? "", 10);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  return fallback;
}

const port = readPort();
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
if (!existsSync(nextBin)) {
  console.error(
    "Next.js binary not found. Run `pnpm install` in packages/runner-ui (or the monorepo root).",
  );
  process.exit(1);
}

const hasBuild = existsSync(join(root, ".next", "BUILD_ID"));
const mode = hasBuild ? "start" : "dev";
const child = spawn(
  process.execPath,
  [nextBin, mode, "-H", "127.0.0.1", "-p", String(port)],
  {
    cwd: root,
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "inherit",
  },
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    child.kill(sig);
  });
}

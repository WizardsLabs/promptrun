#!/usr/bin/env node
/**
 * Offline cloud-upload demo: start a mock ingest server, run
 * `promptrun upload fixtures/sample-run.json`, assert the POST body.
 * No real cloud, no LLMs, no telemetry — safe for CI.
 *
 * Uses async spawn (not spawnSync) so the mock server can accept
 * connections while the CLI child runs.
 *
 * Usage (from examples/cloud-upload):
 *   node scripts/check-upload.mjs
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { startMockCloud } from "./mock-cloud-server.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const require = createRequire(import.meta.url);

function loadCore() {
  try {
    return require("@promptrun/core");
  } catch {
    return require(join(root, "../../packages/core/dist/index.js"));
  }
}

function runCli(cli, args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => {
      stdout += c;
    });
    child.stderr.on("data", (c) => {
      stderr += c;
    });
    child.on("error", (err) => {
      resolve({ status: 1, stdout, stderr: String(err), error: err });
    });
    child.on("close", (code) => {
      resolve({ status: code ?? 1, stdout, stderr });
    });
  });
}

const { RunResultSchema } = loadCore();

const fixturePath = join(root, "fixtures/sample-run.json");
const raw = JSON.parse(readFileSync(fixturePath, "utf8"));
const parsed = RunResultSchema.safeParse(raw);
if (!parsed.success) {
  console.error("Invalid fixture:", parsed.error.message);
  process.exit(2);
}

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
if (!cli) {
  console.error("CLI binary not found; build @promptrun/cli first");
  process.exit(2);
}

const token = "promptrun_dev_token";
const mock = await startMockCloud({ token });

try {
  const r = await runCli(
    cli,
    [
      "upload",
      fixturePath,
      "--endpoint",
      mock.baseUrl,
      "--token",
      token,
      "--upload-mode",
      "results-only",
      "--project-id",
      "cloud-upload-example",
    ],
    {
      ...process.env,
      // Ensure env cannot steer the CLI at a real host during CI.
      PROMPTRUN_CLOUD_URL: mock.baseUrl,
      PROMPTRUN_CLOUD_TOKEN: token,
    },
  );

  if (r.status !== 0) {
    console.error("promptrun upload failed:", r.stderr || r.stdout);
    process.exit(1);
  }

  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const checks = [
    ["CLI exit 0", r.status === 0],
    ["CLI mentions uploaded", /uploaded/i.test(out)],
    ["CLI mentions run id", /run_mock_1/i.test(out)],
    ["mock received one POST", mock.posts.length === 1],
    ["uploadMode query", mock.posts[0]?.uploadMode === "results-only"],
    [
      "fixture run id in body",
      mock.posts[0]?.body?.id === "run-cloud-upload-fixture",
    ],
    [
      "projectId set",
      mock.posts[0]?.body?.projectId === "cloud-upload-example",
    ],
    [
      "metadata.uploadMode",
      mock.posts[0]?.body?.metadata?.uploadMode === "results-only",
    ],
    ["no unexpected hosts", mock.baseUrl.startsWith("http://127.0.0.1:")],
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
    console.error("\nCLI output:\n", out);
    console.error("\nMock posts:\n", JSON.stringify(mock.posts, null, 2));
    process.exit(1);
  }

  console.log("\nAll cloud-upload checks passed (mock only).");
} finally {
  await mock.close();
}

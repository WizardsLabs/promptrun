#!/usr/bin/env node
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Register tsx so .ts configs and *.llm.ts tests load under Node ESM.
try {
  const tsxPath = require.resolve("tsx/esm");
  register(tsxPath, pathToFileURL("./"));
} catch {
  try {
    register("tsx/esm", pathToFileURL("./"));
  } catch {
    // continue; build artifacts are plain JS
  }
}

const { runCli } = await import("../dist/cli/cli.js");
await runCli(process.argv);

#!/usr/bin/env node
/**
 * Offline validation of PromptRun opt-in `--trace-file` output.
 * Safe for CI: no network, mock judge already used by the suite.
 *
 * Usage (from examples/support-bot):
 *   pnpm exec promptrun run --trace-file .promptrun/trace.json
 *   node scripts/validate-trace.mjs .promptrun/trace.json
 *
 * Optional second arg: otlp path
 *   pnpm exec promptrun run --trace-file .promptrun/trace.otlp.json --trace-format otlp-json
 *   node scripts/validate-trace.mjs .promptrun/trace.json .promptrun/trace.otlp.json
 */
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync, existsSync } from "node:fs";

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

const { parseTraceFile, TRACE_SCHEMA_VERSION } = loadCore();

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error(
    "Usage: node scripts/validate-trace.mjs <trace.json> [trace.otlp.json]",
  );
  process.exit(2);
}

function validateOne(relOrAbs) {
  const path = resolve(root, relOrAbs);
  if (!existsSync(path)) {
    console.error(`Missing trace file: ${path}`);
    process.exit(1);
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    console.error(`Invalid JSON at ${path}:`, err.message);
    process.exit(1);
  }

  let doc;
  try {
    doc = parseTraceFile(raw);
  } catch (err) {
    console.error(`Schema validation failed for ${path}:`, err.message);
    process.exit(1);
  }

  if (doc.schemaVersion !== TRACE_SCHEMA_VERSION) {
    console.error(
      `Unexpected schemaVersion ${doc.schemaVersion} (want ${TRACE_SCHEMA_VERSION})`,
    );
    process.exit(1);
  }

  if (doc.format === "promptrun") {
    if (!Array.isArray(doc.timeline) || doc.timeline.length === 0) {
      console.error("promptrun trace: expected non-empty timeline");
      process.exit(1);
    }
    for (const ev of doc.timeline) {
      if (typeof ev.ts !== "number" || typeof ev.type !== "string") {
        console.error("promptrun trace: event missing ts/type");
        process.exit(1);
      }
    }
    console.log(
      `✓ ${path}: format=promptrun runId=${doc.runId} events=${doc.timeline.length}`,
    );
  } else if (doc.format === "otlp-json") {
    const spans =
      doc.resourceSpans?.[0]?.scopeSpans?.[0]?.spans ?? [];
    if (spans.length === 0) {
      console.error("otlp-json trace: expected at least one span");
      process.exit(1);
    }
    for (const s of spans) {
      if (
        !s.traceId ||
        !s.spanId ||
        !s.name ||
        !s.startTimeUnixNano ||
        !s.endTimeUnixNano
      ) {
        console.error("otlp-json trace: span missing required fields");
        process.exit(1);
      }
    }
    console.log(
      `✓ ${path}: format=otlp-json runId=${doc.runId} spans=${spans.length}`,
    );
  } else {
    console.error(`Unknown format: ${doc.format}`);
    process.exit(1);
  }
}

for (const p of paths) validateOne(p);
console.log("\nAll trace file schema checks passed (local file only, no egress).");

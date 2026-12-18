#!/usr/bin/env node
/**
 * Fail CI if unexpected analytics / telemetry SDKs appear in workspace
 * package.json deps or as direct imports in first-party source.
 *
 * Mentions in docs/ and this script itself are allowed (privacy docs name
 * the banned SDKs on purpose).
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

/** npm package name prefixes / exact names that must not appear as deps */
const BANNED_DEP_PATTERNS = [
  /^@sentry\//,
  /^sentry$/,
  /^@posthog\//,
  /^posthog-/,
  /^posthog$/,
  /^@amplitude\//,
  /^amplitude-/,
  /^mixpanel$/,
  /^mixpanel-browser$/,
  /^@segment\//,
  /^analytics-node$/,
  /^analytics\.js$/,
  /^@fullstory\//,
  /^fullstory$/,
  /^@hotjar\//,
  /^hotjar$/,
  /^logrocket$/,
  /^@logrocket\//,
  /^@bugsnag\//,
  /^bugsnag$/,
  /^rollbar$/,
  /^@datadog\/browser-rum$/,
  /^@datadog\/browser-logs$/,
  /^dd-trace$/,
  /^newrelic$/,
  /^@newrelic\//,
  /^@honeycombio\//,
  /^statsig-/,
  /^@statsig\//,
  /^launchdarkly-/,
  /^@launchdarkly\//,
  /^plausible-tracker$/,
  /^@plausible-analytics\//,
  /^react-ga$/,
  /^react-ga4$/,
  /^@google-analytics\//,
  /^gtag$/,
  /^@vercel\/analytics$/,
  /^@vercel\/speed-insights$/,
  /^rudder-sdk-/,
  /^@rudderstack\//,
  /^heap-/,
  /^@heap\//,
  /^@openpanel\//,
  /^openpanel$/,
  /^@microsoft\/applicationinsights-/,
  /^applicationinsights$/,
  /^@elastic\/apm-/,
  /^elastic-apm-node$/,
  // OpenTelemetry SDKs that register a global TracerProvider (E4: file-only traces)
  /^@opentelemetry\/sdk-node$/,
  /^@opentelemetry\/sdk-trace-node$/,
  /^@opentelemetry\/sdk-trace-base$/,
  /^@opentelemetry\/auto-instrumentations-node$/,
  /^@opentelemetry\/exporter-sdk$/,
];

/** Import / require substrings that indicate embedding an analytics SDK */
const BANNED_IMPORT_NEEDLES = [
  "posthog-js",
  "posthog-node",
  "@posthog/",
  "@sentry/",
  "sentry-sdk",
  "@amplitude/",
  "amplitude-js",
  "mixpanel-browser",
  "mixpanel",
  "@segment/",
  "analytics-node",
  "@fullstory/",
  "logrocket",
  "@bugsnag/",
  "rollbar",
  "@datadog/browser-rum",
  "dd-trace",
  "newrelic",
  "@honeycombio/",
  "statsig-node",
  "statsig-js",
  "launchdarkly-node",
  "launchdarkly-js",
  "plausible-tracker",
  "react-ga4",
  "react-ga",
  "@vercel/analytics",
  "@vercel/speed-insights",
  "@rudderstack/",
  "rudder-sdk-js",
  "@openpanel/",
  "applicationinsights",
  "elastic-apm-node",
  "@opentelemetry/sdk-node",
  "@opentelemetry/sdk-trace-node",
  "@opentelemetry/sdk-trace-base",
  "@opentelemetry/auto-instrumentations-node",
  "NodeTracerProvider",
  "BasicTracerProvider",
  "registerInstrumentations",
];

const SKIP_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  "dist",
  ".next",
  "coverage",
  ".turbo",
  ".vitepress",
  "docs", // privacy docs intentionally name banned SDKs
]);

const SOURCE_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
]);

const failures = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIR_NAMES.has(name)) continue;
    const path = join(dir, name);
    let st;
    try {
      st = statSync(path);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function isBannedDep(name) {
  return BANNED_DEP_PATTERNS.some((re) => re.test(name));
}

function checkPackageJson(file) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    failures.push(`${relative(root, file)}: invalid JSON`);
    return;
  }
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    const block = pkg[field];
    if (!block || typeof block !== "object") continue;
    for (const name of Object.keys(block)) {
      if (isBannedDep(name)) {
        failures.push(
          `${relative(root, file)}: banned telemetry/analytics dependency "${name}" in ${field}`,
        );
      }
    }
  }
}

function lineLooksLikeImport(line, needle) {
  const trimmed = line.trim();
  if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
    return false;
  }
  // Allow env that *disables* telemetry (Next.js, etc.)
  if (/TELEMETRY_DISABLED|telemetry.?disabled/i.test(trimmed)) return false;
  if (
    trimmed.includes(`from "${needle}`) ||
    trimmed.includes(`from '${needle}`) ||
    trimmed.includes(`require("${needle}`) ||
    trimmed.includes(`require('${needle}`) ||
    trimmed.includes(`import("${needle}`) ||
    trimmed.includes(`import('${needle}`)
  ) {
    return true;
  }
  // Bare package name as import path fragment
  if (
    new RegExp(
      String.raw`(?:from|require\(|import\()\s*['"][^'"]*${escapeRegExp(needle)}`,
    ).test(trimmed)
  ) {
    return true;
  }
  return false;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function checkSourceFile(file) {
  const rel = relative(root, file);
  // This checker lists banned needles; skip self
  if (rel === "scripts/check-no-telemetry.mjs") return;

  const ext = file.slice(file.lastIndexOf("."));
  if (!SOURCE_EXT.has(ext)) return;

  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const needle of BANNED_IMPORT_NEEDLES) {
      if (!line.includes(needle)) continue;
      if (lineLooksLikeImport(line, needle)) {
        failures.push(
          `${rel}:${i + 1}: unexpected analytics/telemetry import matching "${needle}"`,
        );
      }
    }
  }
}

const files = walk(root);
for (const file of files) {
  if (file.endsWith("package.json")) checkPackageJson(file);
  else checkSourceFile(file);
}

if (failures.length) {
  console.error("Telemetry / analytics SDK check FAILED:\n");
  for (const f of failures) console.error(`  - ${f}`);
  console.error(
    "\nPromptRun must not ship silent egress SDKs. See docs/guide/privacy.md.",
  );
  process.exit(1);
}

console.log(
  `Telemetry check OK (${files.filter((f) => f.endsWith("package.json")).length} package.json, source scanned).`,
);
